//! What OpenClick draws over the screen while the person chooses a target or confirms it.
//! The mouse goes through all of it.
use crate::window::{Window, use_physical_pixels};
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex, PoisonError};
use std::thread::{self, JoinHandle};
use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM};
use windows::Win32::Graphics::Gdi::{
    AC_SRC_ALPHA, AC_SRC_OVER, ANTIALIASED_QUALITY, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION,
    CreateCompatibleDC, CreateDIBSection, CreateFontIndirectW, DIB_RGB_COLORS, DT_CALCRECT,
    DT_END_ELLIPSIS, DT_NOPREFIX, DT_SINGLELINE, DeleteDC, DeleteObject, DrawTextW, FW_SEMIBOLD,
    GdiFlush, GetMonitorInfoW, HBITMAP, HDC, HFONT, HGDIOBJ, MONITOR_DEFAULTTONEAREST, MONITORINFO,
    MonitorFromPoint, SelectObject, SetBkMode, SetTextColor, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Accessibility::{
    NotificationKind_Other, NotificationProcessing_MostRecent, UiaHostProviderFromHwnd,
    UiaRaiseNotificationEvent,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI, SystemParametersInfoForDpi};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetCursorPos, GetMessageW,
    HWND_TOPMOST, MSG, NONCLIENTMETRICSW, PM_NOREMOVE, PeekMessageW, PostThreadMessageW,
    RegisterClassW, SPI_GETNONCLIENTMETRICS, SW_HIDE, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    SWP_SHOWWINDOW, SetForegroundWindow, SetTimer, SetWindowPos, SetWindowTextW, ShowWindow,
    ULW_ALPHA, UpdateLayeredWindow, WM_APP, WM_QUIT, WM_TIMER, WNDCLASSW, WS_EX_LAYERED,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};
use windows::core::{BSTR, HSTRING, PCWSTR, w};

/// Red, green and blue.
type Colour = [f32; 3];
const BLUE: Colour = [47.0, 119.0, 255.0];
const WHITE: Colour = [255.0, 255.0, 255.0];
const DARK: Colour = [16.0, 20.0, 31.0];
const EDGE: Colour = [104.0, 119.0, 158.0];
const FAINT: Colour = [190.0, 200.0, 222.0];

const CLASS: PCWSTR = w!("OpenClickOverlay");
/// There is another picture to draw.
const DRAW: u32 = WM_APP + 1;
/// Milliseconds between two looks at the pointer.
const FOLLOW: u32 = 15;

/// Where a click lands, in pixels of the screen.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Mark {
    /// Around the control that is pressed.
    Frame(RECT),
    Cross(POINT),
}

#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub(crate) struct Picture {
    pub marks: Vec<Mark>,
    /// Beside the pointer. The first line stands out.
    pub label: Option<[String; 2]>,
}

/// What else the thread that draws can do. It has to be quick, because the mouse waits.
pub(crate) trait Guest {
    /// Every few milliseconds.
    fn tick(&mut self) -> After;
    fn message(&mut self, message: &MSG) -> After;
    /// The screen is clean, and somebody waits until this is done.
    fn leave(&mut self) {}
    /// Nobody waits any more.
    fn stay(&mut self) {}
}

pub(crate) enum After {
    Nothing,
    /// Clean the screen now.
    Clear,
}

/// Draws in a thread of its own, so that a program that answers slowly holds nothing up.
pub(crate) struct Overlay {
    /// Its number belongs to it as long as somebody holds on to the thread.
    _thread: JoinHandle<()>,
    id: u32,
    /// Hears when the screen is clean.
    clean: Receiver<()>,
    /// The window of the label.
    label: isize,
    picture: Arc<Mutex<Picture>>,
}

impl Overlay {
    /// `make` is called in the thread that draws.
    pub fn new<G: Guest>(make: impl FnOnce() -> Option<G> + Send + 'static) -> Option<Overlay> {
        let (ready, started) = channel();
        let (cleaned, clean) = channel();
        let picture = Arc::new(Mutex::new(Picture::default()));
        let next = picture.clone();
        let thread = thread::spawn(move || {
            if let Some(mut guest) = run(make, &ready, &next) {
                guest.leave();
                let _ = cleaned.send(());
                guest.stay();
            }
        });
        let (id, label) = started.recv().ok()?;
        Some(Overlay {
            _thread: thread,
            id,
            clean,
            label,
            picture,
        })
    }

    /// While the panel is away, what the person types by mistake reaches no other program. It
    /// also keeps the right to bring the panel back to the front.
    pub fn take_keyboard(&self) {
        // SAFETY: Windows checks the handle. The window belongs to this program.
        let _ = unsafe { SetForegroundWindow(HWND(self.label as *mut c_void)) };
    }

    pub fn show(&self, picture: Picture) {
        let mut next = self.picture.lock().unwrap_or_else(PoisonError::into_inner);
        if *next != picture {
            *next = picture;
            self.post(DRAW);
        }
    }

    fn post(&self, message: u32) {
        // SAFETY: it only puts a number in the queue of that thread.
        let _ = unsafe { PostThreadMessageW(self.id, message, WPARAM(0), LPARAM(0)) };
    }
}

impl Drop for Overlay {
    /// Nothing is left on the screen afterwards.
    fn drop(&mut self) {
        self.post(WM_QUIT);
        // An error says that the thread is over.
        let _ = self.clean.recv();
    }
}

/// For marks that anybody can take away at any moment.
pub(crate) struct Until(pub Arc<AtomicBool>);

impl Guest for Until {
    fn tick(&mut self) -> After {
        if self.0.load(Ordering::Relaxed) {
            After::Clear
        } else {
            After::Nothing
        }
    }

    fn message(&mut self, _: &MSG) -> After {
        After::Nothing
    }
}

/// Draws until it is over, and gives the guest back.
fn run<G: Guest>(
    make: impl FnOnce() -> Option<G>,
    ready: &Sender<(u32, isize)>,
    next: &Mutex<Picture>,
) -> Option<G> {
    use_physical_pixels();
    let mut message = MSG::default();
    // The queue exists from the first question on.
    // SAFETY: it only looks at the messages of this thread.
    let _ = unsafe { PeekMessageW(&mut message, None, 0, 0, PM_NOREMOVE) };
    let mut stage = Stage::new()?;
    let mut guest = make()?;
    // SAFETY: calls with our own values, on the thread that made the windows.
    unsafe {
        SetTimer(Some(stage.label.0), 1, FOLLOW, None);
        let label = stage.label.0.0 as isize;
        ready.send((GetCurrentThreadId(), label)).ok()?;
        // It is over with WM_QUIT, or with an error.
        while GetMessageW(&mut message, None, 0, 0).0 > 0 {
            match message.message {
                DRAW => {
                    let picture = next.lock().unwrap_or_else(PoisonError::into_inner).clone();
                    stage.draw(picture);
                }
                WM_TIMER => {
                    if let After::Clear = guest.tick() {
                        stage.draw(Picture::default());
                    }
                    stage.follow();
                }
                _ => {
                    if let After::Clear = guest.message(&message) {
                        stage.draw(Picture::default());
                    }
                    DispatchMessageW(&message);
                }
            }
        }
    }
    Some(guest)
}

struct Stage {
    label: Layer,
    marks: Vec<Layer>,
    shown: Picture,
    /// Of the label, for the scaling of the screen where it is.
    size: SIZE,
    dpi: u32,
    pointer: POINT,
}

impl Stage {
    fn new() -> Option<Stage> {
        Some(Stage {
            label: Layer::new()?,
            marks: Vec::new(),
            shown: Picture::default(),
            size: SIZE::default(),
            dpi: 0,
            pointer: POINT::default(),
        })
    }

    fn draw(&mut self, picture: Picture) {
        if picture.marks != self.shown.marks {
            while self.marks.len() < picture.marks.len()
                && let Some(layer) = Layer::new()
            {
                self.marks.push(layer);
            }
            for (at, layer) in self.marks.iter().enumerate() {
                match picture.marks.get(at) {
                    Some(mark) => layer.mark(*mark),
                    None => layer.hide(),
                }
            }
        }
        if picture.label != self.shown.label {
            match &picture.label {
                Some(lines) => {
                    // The way to go on is said once, and shown all the time.
                    let first = self.shown.label.is_none();
                    let words = if first {
                        lines.join(". ")
                    } else {
                        lines[0].clone()
                    };
                    self.pointer = pointer().unwrap_or_default();
                    self.write(lines);
                    self.label.say(&words);
                }
                None => self.label.hide(),
            }
        }
        self.shown = picture;
    }

    fn write(&mut self, lines: &[String; 2]) {
        self.dpi = dpi_at(self.pointer);
        if let Some(canvas) = label(lines, self.dpi) {
            self.size = canvas.size();
            self.label.put(self.beside(), &canvas);
        }
    }

    /// The label goes with the pointer.
    fn follow(&mut self) {
        let Some(lines) = self.shown.label.clone() else {
            return;
        };
        let Some(pointer) = pointer().filter(|point| *point != self.pointer) else {
            return;
        };
        self.pointer = pointer;
        if dpi_at(pointer) == self.dpi {
            self.label.move_to(self.beside());
        } else {
            self.write(&lines);
        }
    }

    /// Below the pointer and to its right, or on the other side at the edge of the screen.
    fn beside(&self) -> POINT {
        let screen = screen_at(self.pointer);
        let gap = |pixels: i32| pixels * self.dpi as i32 / 96;
        let (mut x, mut y) = (self.pointer.x + gap(18), self.pointer.y + gap(22));
        if x + self.size.cx > screen.right {
            x = self.pointer.x - gap(12) - self.size.cx;
        }
        if y + self.size.cy > screen.bottom {
            y = self.pointer.y - gap(12) - self.size.cy;
        }
        POINT {
            x: x.max(screen.left),
            y: y.max(screen.top),
        }
    }
}

pub(crate) fn pointer() -> Option<POINT> {
    let mut point = POINT::default();
    // SAFETY: the pointer is to our own value.
    unsafe { GetCursorPos(&mut point) }.ok()?;
    Some(point)
}

fn dpi_at(point: POINT) -> u32 {
    let (mut x, mut y) = (0, 0);
    // SAFETY: the pointers are to our own values.
    let _ = unsafe {
        let monitor = MonitorFromPoint(point, MONITOR_DEFAULTTONEAREST);
        GetDpiForMonitor(monitor, MDT_EFFECTIVE_DPI, &mut x, &mut y)
    };
    if x == 0 { 96 } else { x }
}

fn screen_at(point: POINT) -> RECT {
    let mut details = MONITORINFO {
        cbSize: size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    // SAFETY: the size is that of the value.
    unsafe {
        let monitor = MonitorFromPoint(point, MONITOR_DEFAULTTONEAREST);
        let _ = GetMonitorInfoW(monitor, &mut details);
    }
    details.rcMonitor
}

unsafe extern "system" fn window(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    // SAFETY: it passes on what Windows sent.
    unsafe { DefWindowProcW(window, message, w, l) }
}

/// A window that is only a picture.
struct Layer(HWND);

// SAFETY, for this whole block: the window is ours and lives as long as the value.
impl Layer {
    fn new() -> Option<Layer> {
        // SAFETY: see above.
        unsafe {
            let instance = GetModuleHandleW(None).ok()?;
            let class = WNDCLASSW {
                lpfnWndProc: Some(window),
                hInstance: instance.into(),
                lpszClassName: CLASS,
                ..Default::default()
            };
            // It fails from the second time on, because it is there already.
            RegisterClassW(&class);
            let style = WS_EX_LAYERED
                | WS_EX_TRANSPARENT
                | WS_EX_NOACTIVATE
                | WS_EX_TOPMOST
                | WS_EX_TOOLWINDOW;
            let made = CreateWindowExW(
                style,
                CLASS,
                w!(""),
                WS_POPUP,
                0,
                0,
                0,
                0,
                None,
                None,
                Some(instance.into()),
                None,
            );
            made.ok().map(Layer)
        }
    }

    fn put(&self, place: POINT, canvas: &Canvas) {
        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as u8,
            BlendFlags: 0,
            SourceConstantAlpha: 255,
            AlphaFormat: AC_SRC_ALPHA as u8,
        };
        // SAFETY: see above. The canvas lives until the call is over.
        unsafe {
            let _ = UpdateLayeredWindow(
                self.0,
                None,
                Some(&place),
                Some(&canvas.size()),
                Some(canvas.dc),
                Some(&POINT::default()),
                COLORREF(0),
                Some(&blend),
                ULW_ALPHA,
            );
            let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW;
            let _ = SetWindowPos(self.0, Some(HWND_TOPMOST), 0, 0, 0, 0, flags);
        }
    }

    fn move_to(&self, place: POINT) {
        let flags = SWP_NOSIZE | SWP_NOACTIVATE;
        // SAFETY: see above.
        let _ = unsafe { SetWindowPos(self.0, Some(HWND_TOPMOST), place.x, place.y, 0, 0, flags) };
    }

    fn hide(&self) {
        // SAFETY: see above.
        let _ = unsafe { ShowWindow(self.0, SW_HIDE) };
    }

    fn mark(&self, mark: Mark) {
        let drawn = match mark {
            Mark::Frame(area) => frame(area),
            Mark::Cross(point) => cross(point),
        };
        match drawn {
            Some((place, canvas)) => self.put(place, &canvas),
            None => self.hide(),
        }
    }

    /// For somebody who cannot see it.
    fn say(&self, words: &str) {
        // SAFETY: see above. Windows copies the texts.
        unsafe {
            let _ = SetWindowTextW(self.0, &HSTRING::from(words));
            if let Ok(provider) = UiaHostProviderFromHwnd(self.0) {
                let _ = UiaRaiseNotificationEvent(
                    &provider,
                    NotificationKind_Other,
                    NotificationProcessing_MostRecent,
                    &BSTR::from(words),
                    &BSTR::from("openclick"),
                );
            }
        }
    }
}

impl Drop for Layer {
    fn drop(&mut self) {
        // SAFETY: nobody else destroys it, and it is the thread that made it.
        let _ = unsafe { DestroyWindow(self.0) };
    }
}

/// How far a place is outside of a rounded rectangle around the origin. Negative inside.
fn outside(x: f32, y: f32, half: (f32, f32), radius: f32) -> f32 {
    let (x, y) = (x.abs() - half.0 + radius, y.abs() - half.1 + radius);
    x.max(0.0).hypot(y.max(0.0)) + x.max(y).min(0.0) - radius
}

/// How much of a pixel belongs to a shape, from how far its middle is outside.
fn covered(distance: f32) -> f32 {
    (0.5 - distance).clamp(0.0, 1.0)
}

fn mix(from: Colour, to: Colour, part: f32) -> Colour {
    std::array::from_fn(|at| from[at] + (to[at] - from[at]) * part)
}

/// The pixel as Windows wants it: the colour is multiplied by how solid it is.
fn pixel(colour: Colour, solid: f32) -> u32 {
    let [red, green, blue] = colour.map(|part| (part * solid + 0.5) as u32);
    ((solid * 255.0 + 0.5) as u32) << 24 | red << 16 | green << 8 | blue
}

/// Blue with a white edge, which can be seen on any ground.
fn line(distance: f32, scale: f32) -> u32 {
    let colour = mix(WHITE, BLUE, covered(distance));
    pixel(colour, covered(distance - 2.0 * scale))
}

fn frame(area: RECT) -> Option<(POINT, Canvas)> {
    let middle = POINT {
        x: area.left.midpoint(area.right),
        y: area.top.midpoint(area.bottom),
    };
    let scale = dpi_at(middle) as f32 / 96.0;
    // A gap, the blue line and the white one.
    let around = (6.0 * scale).ceil() as i32;
    let (width, height) = (
        area.right - area.left + 2 * around,
        area.bottom - area.top + 2 * around,
    );
    let mut canvas = Canvas::new(width, height)?;
    let half = (width as f32 / 2.0, height as f32 / 2.0);
    let radius = 9.0 * scale;
    // Everything further inside is empty.
    let band = (radius * 2.0).ceil() as usize;
    let (columns, rows) = (width as usize, height as usize);
    for (y, row) in canvas.pixels().chunks_exact_mut(columns).enumerate() {
        let whole = y < band || y + band >= rows || columns <= 2 * band;
        for (x, target) in row.iter_mut().enumerate() {
            if !whole && x >= band && x + band < columns {
                continue;
            }
            let place = (x as f32 + 0.5 - half.0, y as f32 + 0.5 - half.1);
            // Zero at the outer end of the blue line.
            let distance = outside(place.0, place.1, half, radius) + 2.0 * scale;
            let hollow = covered(distance + 3.0 * scale);
            *target = if hollow < 1.0 {
                fade(line(distance, scale), 1.0 - hollow)
            } else {
                0
            };
        }
    }
    let place = POINT {
        x: area.left - around,
        y: area.top - around,
    };
    Some((place, canvas))
}

/// Four lines around the point. The point itself stays free.
fn cross(point: POINT) -> Option<(POINT, Canvas)> {
    let scale = dpi_at(point) as f32 / 96.0;
    let half = (24.0 * scale).ceil() as i32;
    let mut canvas = Canvas::new(2 * half + 1, 2 * half + 1)?;
    let columns = (2 * half + 1) as usize;
    let (gap, length, thick) = (5.0 * scale, 14.0 * scale, 1.5 * scale);
    for (y, row) in canvas.pixels().chunks_exact_mut(columns).enumerate() {
        for (x, target) in row.iter_mut().enumerate() {
            let (x, y) = (
                (x as f32 - half as f32).abs(),
                (y as f32 - half as f32).abs(),
            );
            // The four are the same line, turned around.
            let (along, across) = (x.max(y), x.min(y));
            let size = (length / 2.0, thick);
            let distance = outside(along - gap - length / 2.0, across, size, thick);
            *target = line(distance, scale);
        }
    }
    let place = POINT {
        x: point.x - half,
        y: point.y - half,
    };
    Some((place, canvas))
}

fn fade(pixel: u32, part: f32) -> u32 {
    let bytes = pixel.to_le_bytes();
    u32::from_le_bytes(bytes.map(|byte| (f32::from(byte) * part + 0.5) as u8))
}

struct Font(HFONT);

impl Font {
    /// The one that Windows uses in its own messages, also with larger text.
    fn new(dpi: u32, title: bool) -> Font {
        let mut metrics = NONCLIENTMETRICSW {
            cbSize: size_of::<NONCLIENTMETRICSW>() as u32,
            ..Default::default()
        };
        // SAFETY: the size is that of the value.
        unsafe {
            let _ = SystemParametersInfoForDpi(
                SPI_GETNONCLIENTMETRICS.0,
                metrics.cbSize,
                Some((&raw mut metrics).cast::<c_void>()),
                0,
                dpi,
            );
            let mut font = metrics.lfMessageFont;
            font.lfQuality = ANTIALIASED_QUALITY;
            if title {
                font.lfWeight = FW_SEMIBOLD.0 as i32;
                font.lfHeight = font.lfHeight * 7 / 6;
            }
            Font(CreateFontIndirectW(&font))
        }
    }
}

impl Drop for Font {
    fn drop(&mut self) {
        // SAFETY: it is ours, and no canvas uses it any more.
        let _ = unsafe { DeleteObject(self.0.into()) };
    }
}

fn label(lines: &[String; 2], dpi: u32) -> Option<Canvas> {
    let scale = dpi as f32 / 96.0;
    let real = |pixels: f32| (pixels * scale).round() as i32;
    let fonts = [Font::new(dpi, true), Font::new(dpi, false)];
    let measure = Canvas::new(1, 1)?;
    let sizes = [0, 1].map(|at| measure.text(&lines[at], &fonts[at], None));
    let (across, down, between) = (real(12.0), real(9.0), real(3.0));
    let width = sizes[0].cx.max(sizes[1].cx).min(real(420.0));
    let height = sizes[0].cy + between + sizes[1].cy;
    let mut canvas = Canvas::new(width + 2 * across, height + 2 * down)?;
    canvas.pixels().fill(pixel(DARK, 1.0));
    let mut top = down;
    for (at, colour) in [WHITE, FAINT].into_iter().enumerate() {
        let area = RECT {
            left: across,
            top,
            right: across + width,
            bottom: top + sizes[at].cy,
        };
        canvas.text(&lines[at], &fonts[at], Some((area, colour)));
        top = area.bottom + between;
    }
    // Writing leaves holes, because it knows nothing of how solid a pixel is.
    let size = canvas.size();
    let half = (size.cx as f32 / 2.0, size.cy as f32 / 2.0);
    let radius = 8.0 * scale;
    let columns = size.cx as usize;
    for (y, row) in canvas.pixels().chunks_exact_mut(columns).enumerate() {
        for (x, target) in row.iter_mut().enumerate() {
            let place = (x as f32 + 0.5 - half.0, y as f32 + 0.5 - half.1);
            let distance = outside(place.0, place.1, half, radius);
            let [blue, green, red, _] = target.to_le_bytes().map(f32::from);
            let colour = mix(EDGE, [red, green, blue], covered(distance + scale));
            *target = pixel(colour, covered(distance));
        }
    }
    Some(canvas)
}

/// Pixels in memory that Windows can write in and put on the screen.
struct Canvas {
    dc: HDC,
    bitmap: HBITMAP,
    old: HGDIOBJ,
    pixels: *mut u32,
    width: i32,
    height: i32,
}

// SAFETY, for this whole block: the things of Windows are ours and live as long as the value.
impl Canvas {
    /// Empty at first.
    fn new(width: i32, height: i32) -> Option<Canvas> {
        let details = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                // The first row is the upper one.
                biHeight: -height,
                biPlanes: 1,
                biBitCount: 32,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut pixels = std::ptr::null_mut();
        // SAFETY: see above. Windows makes room for one number in each pixel.
        unsafe {
            let dc = CreateCompatibleDC(None);
            let made = CreateDIBSection(Some(dc), &details, DIB_RGB_COLORS, &mut pixels, None, 0);
            let Ok(bitmap) = made else {
                let _ = DeleteDC(dc);
                return None;
            };
            Some(Canvas {
                dc,
                bitmap,
                old: SelectObject(dc, bitmap.into()),
                pixels: pixels.cast(),
                width,
                height,
            })
        }
    }

    fn size(&self) -> SIZE {
        SIZE {
            cx: self.width,
            cy: self.height,
        }
    }

    fn pixels(&mut self) -> &mut [u32] {
        // SAFETY: see above. Nothing else writes there once Windows has finished.
        unsafe {
            let _ = GdiFlush();
            std::slice::from_raw_parts_mut(self.pixels, self.width as usize * self.height as usize)
        }
    }

    /// Writes one line, or only measures it.
    fn text(&self, line: &str, font: &Font, place: Option<(RECT, Colour)>) -> SIZE {
        let mut text: Vec<u16> = line.encode_utf16().collect();
        let (mut area, colour) = place.unwrap_or_default();
        // Asked for the end that fits, Windows measures only that end.
        let how = match place {
            None => DT_CALCRECT,
            Some(_) => DT_END_ELLIPSIS,
        };
        let [red, green, blue] = colour.map(|part| part as u32);
        // SAFETY: see above. The font goes back before it can be deleted.
        unsafe {
            let before = SelectObject(self.dc, font.0.into());
            SetBkMode(self.dc, TRANSPARENT);
            SetTextColor(self.dc, COLORREF(blue << 16 | green << 8 | red));
            DrawTextW(
                self.dc,
                &mut text,
                &mut area,
                DT_SINGLELINE | DT_NOPREFIX | how,
            );
            SelectObject(self.dc, before);
        }
        SIZE {
            cx: area.right - area.left,
            cy: area.bottom - area.top,
        }
    }
}

impl Drop for Canvas {
    fn drop(&mut self) {
        // SAFETY: see above.
        unsafe {
            SelectObject(self.dc, self.old);
            let _ = DeleteObject(self.bitmap.into());
            let _ = DeleteDC(self.dc);
        }
    }
}

/// The part of a control that can be seen in its window, or the window if there is none.
pub(crate) fn in_sight(area: RECT, window: Window) -> RECT {
    let (width, height) = window.size().unwrap_or_default();
    let POINT { x, y } = window.on_screen(POINT::default());
    let whole = RECT {
        left: x,
        top: y,
        right: x + width,
        bottom: y + height,
    };
    let part = RECT {
        left: area.left.max(whole.left),
        top: area.top.max(whole.top),
        right: area.right.min(whole.right),
        bottom: area.bottom.min(whole.bottom),
    };
    if part.left < part.right && part.top < part.bottom {
        part
    } else {
        whole
    }
}
