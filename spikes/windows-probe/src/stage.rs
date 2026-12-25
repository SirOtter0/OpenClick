//! What stands between the user and the program while the clicks arrive.
use std::sync::mpsc;
use std::thread::{JoinHandle, sleep, spawn};
use std::time::Duration;
use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    BeginPaint, CreateFontIndirectW, CreateSolidBrush, DT_CENTER, DT_NOPREFIX, DT_WORDBREAK,
    DeleteObject, DrawTextW, EndPaint, FW_SEMIBOLD, HFONT, PAINTSTRUCT, SelectObject, SetBkMode,
    SetTextColor, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::HiDpi::{GetDpiForWindow, SystemParametersInfoForDpi};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetClientRect,
    GetForegroundWindow, GetMessageW, GetWindowRect, IsIconic, IsZoomed, MSG, NONCLIENTMETRICSW,
    PostThreadMessageW, RegisterClassExW, SPI_GETNONCLIENTMETRICS, SW_RESTORE, SW_SHOWMINNOACTIVE,
    SW_SHOWNOACTIVATE, SetForegroundWindow, ShowWindow, ShowWindowAsync, WM_PAINT, WM_QUIT,
    WNDCLASSEXW, WS_CAPTION, WS_EX_TOPMOST,
};
use windows::core::w;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Stage {
    Visible,
    /// Covered at the point, with a strip of the window in sight.
    Partly,
    Covered,
    Minimized,
}

impl Stage {
    pub fn name(self) -> &'static str {
        match self {
            Stage::Visible => "a la vista",
            Stage::Partly => "tapada en parte",
            Stage::Covered => "tapada",
            Stage::Minimized => "minimizada",
        }
    }
}

/// Puts the program back as it was when it goes out of scope.
pub enum Scene {
    Untouched,
    Covered {
        _cover: Cover,
    },
    Minimized {
        root: HWND,
        zoomed: bool,
        front: HWND,
    },
}

pub fn prepare(root: HWND, stage: Stage) -> Result<Scene, String> {
    match stage {
        Stage::Visible => Ok(Scene::Untouched),
        Stage::Partly | Stage::Covered => {
            let cover = Cover::over(root, if stage == Stage::Partly { 60 } else { 0 })?;
            // Browsers need a moment to notice that nobody can see them.
            sleep(Duration::from_millis(2000));
            Ok(Scene::Covered { _cover: cover })
        }
        Stage::Minimized => {
            let scene = Scene::Minimized {
                root,
                zoomed: unsafe { IsZoomed(root) }.as_bool(),
                front: unsafe { GetForegroundWindow() },
            };
            let _ = unsafe { ShowWindowAsync(root, SW_SHOWMINNOACTIVE) };
            if !until(|| unsafe { IsIconic(root) }.as_bool()) {
                return Err("No se ha podido minimizar el programa.".into());
            }
            sleep(Duration::from_millis(1500));
            Ok(scene)
        }
    }
}

impl Drop for Scene {
    fn drop(&mut self) {
        if let Scene::Minimized {
            root,
            zoomed,
            front,
        } = *self
        {
            let command = if zoomed {
                SW_RESTORE
            } else {
                SW_SHOWNOACTIVATE
            };
            let _ = unsafe { ShowWindowAsync(root, command) };
            until(|| !unsafe { IsIconic(root) }.as_bool());
            sleep(Duration::from_millis(150));
            // Some programs come to the front when they return.
            if unsafe { GetForegroundWindow() } != front {
                let _ = unsafe { SetForegroundWindow(front) };
            }
        }
    }
}

fn until(done: impl Fn() -> bool) -> bool {
    (0..60).any(|_| {
        sleep(Duration::from_millis(50));
        done()
    })
}

/// An opaque window of the same size, just above the program.
pub struct Cover {
    thread: Option<JoinHandle<()>>,
    id: u32,
}

impl Cover {
    /// `strip` is the width that stays in sight at the right side.
    fn over(root: HWND, strip: i32) -> Result<Self, String> {
        let mut area = RECT::default();
        if unsafe { GetWindowRect(root, &mut area) }.is_err() {
            return Err("La ventana ya no existe.".into());
        }
        let (ready, started) = mpsc::channel();
        let thread = spawn(move || unsafe {
            let class = WNDCLASSEXW {
                cbSize: size_of::<WNDCLASSEXW>() as u32,
                lpfnWndProc: Some(procedure),
                hInstance: GetModuleHandleW(None).unwrap_or_default().into(),
                hbrBackground: CreateSolidBrush(COLORREF(0x0052_3A1F)),
                lpszClassName: w!("OpenClickProbadorTapa"),
                ..Default::default()
            };
            RegisterClassExW(&class);
            let window = CreateWindowExW(
                WS_EX_TOPMOST,
                class.lpszClassName,
                w!("OpenClick tapa tu programa"),
                // Browsers ignore covers without a frame.
                WS_CAPTION,
                area.left,
                area.top,
                area.right - area.left - strip,
                area.bottom - area.top,
                None,
                None,
                Some(class.hInstance),
                None,
            );
            let Ok(window) = window else {
                let _ = ready.send(None);
                return;
            };
            let _ = ShowWindow(window, SW_SHOWNOACTIVATE);
            let _ = ready.send(Some(GetCurrentThreadId()));
            let mut message = MSG::default();
            while GetMessageW(&mut message, None, 0, 0).0 > 0 {
                DispatchMessageW(&message);
            }
            let _ = DestroyWindow(window);
        });
        match started.recv() {
            Ok(Some(id)) => Ok(Cover {
                thread: Some(thread),
                id,
            }),
            _ => Err("No se ha podido tapar el programa.".into()),
        }
    }
}

impl Drop for Cover {
    fn drop(&mut self) {
        let _ = unsafe { PostThreadMessageW(self.id, WM_QUIT, WPARAM(0), LPARAM(0)) };
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

extern "system" fn procedure(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    if message != WM_PAINT {
        return unsafe { DefWindowProcW(window, message, w, l) };
    }
    unsafe {
        let mut paint = PAINTSTRUCT::default();
        let context = BeginPaint(window, &mut paint);
        let font = font(GetDpiForWindow(window), 15, true);
        let old = SelectObject(context, font.into());
        SetBkMode(context, TRANSPARENT);
        SetTextColor(context, COLORREF(0x00FF_FFFF));
        let mut area = RECT::default();
        let _ = GetClientRect(window, &mut area);
        area.top = area.bottom / 3;
        let mut text: Vec<u16> = "Tu programa está debajo.\nLe envío 10 clics sin destaparlo…"
            .encode_utf16()
            .collect();
        DrawTextW(
            context,
            &mut text,
            &mut area,
            DT_CENTER | DT_WORDBREAK | DT_NOPREFIX,
        );
        SelectObject(context, old);
        let _ = DeleteObject(font.into());
        let _ = EndPaint(window, &paint);
    }
    LRESULT(0)
}

/// The font of the system for messages, in points.
pub fn font(dpi: u32, points: i32, heavy: bool) -> HFONT {
    let mut metrics = NONCLIENTMETRICSW {
        cbSize: size_of::<NONCLIENTMETRICSW>() as u32,
        ..Default::default()
    };
    unsafe {
        let _ = SystemParametersInfoForDpi(
            SPI_GETNONCLIENTMETRICS.0,
            metrics.cbSize,
            Some((&raw mut metrics).cast()),
            0,
            dpi,
        );
        metrics.lfMessageFont.lfHeight = -(points * dpi as i32 / 72);
        if heavy {
            metrics.lfMessageFont.lfWeight = FW_SEMIBOLD.0 as i32;
        }
        CreateFontIndirectW(&metrics.lfMessageFont)
    }
}
