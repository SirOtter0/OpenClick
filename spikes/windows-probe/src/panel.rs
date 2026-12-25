//! The small window of the probe.
use crate::engine::{Engine, Method, Outcome, run as clicks, system};
use crate::stage::{Stage, font};
use std::cell::RefCell;
use std::fmt::Write as _;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::Duration;
use windows::Win32::Foundation::{HANDLE, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{COLOR_3DFACE, DeleteObject, GetSysColorBrush, HFONT};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Memory::{GMEM_MOVEABLE, GlobalAlloc, GlobalLock, GlobalUnlock};
use windows::Win32::System::Ole::CF_UNICODETEXT;
use windows::Win32::UI::HiDpi::{AdjustWindowRectExForDpi, GetDpiForWindow};
use windows::Win32::UI::Input::KeyboardAndMouse::{EnableWindow, SetFocus};
use windows::Win32::UI::WindowsAndMessaging::{
    CREATESTRUCTW, CW_USEDEFAULT, CreateWindowExW, DefWindowProcW, DispatchMessageW,
    ES_AUTOVSCROLL, ES_MULTILINE, ES_READONLY, GetCursorPos, GetMessageW, HMENU, HWND_TOPMOST,
    IDC_ARROW, IDI_APPLICATION, IsDialogMessageW, KillTimer, LoadCursorW, LoadIconW, MSG,
    PostMessageW, PostQuitMessage, RegisterClassExW, SW_SHOWNORMAL, SWP_NOACTIVATE, SWP_NOMOVE,
    SWP_NOSIZE, SWP_NOZORDER, SendMessageW, SetTimer, SetWindowPos, SetWindowTextW, ShowWindow,
    TranslateMessage, WINDOW_STYLE, WM_APP, WM_COMMAND, WM_CREATE, WM_DESTROY, WM_DPICHANGED,
    WM_SETFONT, WM_TIMER, WNDCLASSEXW, WS_BORDER, WS_CAPTION, WS_CHILD, WS_CLIPCHILDREN,
    WS_EX_TOPMOST, WS_MINIMIZEBOX, WS_SYSMENU, WS_TABSTOP, WS_VISIBLE, WS_VSCROLL,
};
use windows::core::{HSTRING, w};

const STYLE: WINDOW_STYLE =
    WINDOW_STYLE(WS_CAPTION.0 | WS_SYSMENU.0 | WS_MINIMIZEBOX.0 | WS_CLIPCHILDREN.0);
const SIZE: (i32, i32) = (460, 492);
const CLICKS: u32 = 10;
const NORMAL: u64 = 100;
const SECONDS: u32 = 5;

const PICK: usize = 0;
const START: usize = 1;
const YES: usize = 2;
const SOME: usize = 3;
const NO: usize = 4;
const AGAIN: usize = 5;
const COPY: usize = 6;
const CHOSEN: usize = 8;
const NOTE: usize = 9;
const REPORT: usize = 10;

/// Place in logical pixels, and first text. The order is the order of the Tab key.
const PARTS: [(i32, i32, i32, i32, &str); 11] = [
    (16, 72, 210, 32, "1. Elegir el punto"),
    (16, 164, 210, 32, "2. Empezar la prueba"),
    (16, 270, 100, 32, "Sí, todos"),
    (125, 270, 100, 32, "Solo algunos"),
    (234, 270, 100, 32, "No"),
    (343, 270, 101, 32, "Repetir"),
    (16, 320, 210, 32, "3. Copiar el resultado"),
    (
        16,
        14,
        428,
        50,
        "Comprueba si un programa o un juego responde a los clics mientras usas otra cosa. \
         No mueve tu ratón, no instala nada y no usa internet.",
    ),
    (
        16,
        110,
        428,
        50,
        "Abre tu programa. Después pulsa el botón y deja el ratón quieto encima de lo que quieras \
         pulsar. Tienes 5 segundos.",
    ),
    (
        16,
        202,
        428,
        64,
        "Son de 2 a 7 pruebas de 10 clics. Después de cada una te pregunto si tu programa los ha \
         contado.",
    ),
    (16, 360, 428, 116, ""),
];

struct Trial {
    method: Method,
    stage: Stage,
    /// Milliseconds from one click to the next.
    every: u64,
    outcome: Option<Outcome>,
    answer: Option<&'static str>,
}

impl Trial {
    fn speed(&self) -> &'static str {
        if self.every == NORMAL {
            ", a 10 por segundo"
        } else {
            ""
        }
    }
}

struct Found {
    program: String,
    title: String,
    classes: String,
    scaling: String,
    accessible: &'static str,
    identity: String,
    size: String,
}

enum Order {
    Pick(POINT),
    Try(Method, Stage, u64),
}

enum News {
    Picked(Result<Found, String>),
    Tried(Outcome),
}

struct Panel {
    window: HWND,
    parts: Vec<HWND>,
    font: HFONT,
    orders: Sender<Order>,
    news: Receiver<News>,
    seconds: u32,
    found: Option<Found>,
    trials: Vec<Trial>,
    current: usize,
}

thread_local! {
    static PANEL: RefCell<Option<Panel>> = const { RefCell::new(None) };
}

pub fn run() {
    unsafe {
        let instance = GetModuleHandleW(None).unwrap_or_default().into();
        let class = WNDCLASSEXW {
            cbSize: size_of::<WNDCLASSEXW>() as u32,
            lpfnWndProc: Some(procedure),
            hInstance: instance,
            hIcon: LoadIconW(None, IDI_APPLICATION).unwrap_or_default(),
            hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
            hbrBackground: GetSysColorBrush(COLOR_3DFACE),
            lpszClassName: w!("OpenClickProbador"),
            ..Default::default()
        };
        RegisterClassExW(&class);
        let Ok(window) = CreateWindowExW(
            WS_EX_TOPMOST,
            class.lpszClassName,
            w!("Probador de OpenClick 2"),
            STYLE,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            SIZE.0,
            SIZE.1,
            None,
            None,
            Some(instance),
            None,
        ) else {
            return;
        };
        let _ = ShowWindow(window, SW_SHOWNORMAL);
        let mut message = MSG::default();
        while GetMessageW(&mut message, None, 0, 0).0 > 0 {
            if !IsDialogMessageW(window, &message).as_bool() {
                let _ = TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
    }
}

extern "system" fn procedure(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    let with = |act: &dyn Fn(&mut Panel)| {
        PANEL.with(|cell| {
            if let Ok(mut panel) = cell.try_borrow_mut()
                && let Some(panel) = panel.as_mut()
            {
                act(panel);
            }
        });
        LRESULT(0)
    };
    match message {
        WM_CREATE => {
            let instance = unsafe { (*(l.0 as *const CREATESTRUCTW)).hInstance };
            let panel = Panel::new(window, instance);
            PANEL.with(|cell| *cell.borrow_mut() = Some(panel));
            LRESULT(0)
        }
        // Only presses: the other notifications arrive while the panel changes its own parts.
        WM_COMMAND if w.0 >> 16 == 0 && l.0 != 0 => {
            with(&|panel| panel.pressed((w.0 & 0xffff) - 100))
        }
        WM_TIMER => with(&Panel::tick),
        WM_APP => with(&Panel::hear),
        WM_DPICHANGED => {
            let area = unsafe { *(l.0 as *const RECT) };
            with(&|panel| panel.place(Some(area)))
        }
        WM_DESTROY => {
            unsafe { PostQuitMessage(0) };
            LRESULT(0)
        }
        _ => unsafe { DefWindowProcW(window, message, w, l) },
    }
}

impl Panel {
    fn new(window: HWND, instance: windows::Win32::Foundation::HINSTANCE) -> Self {
        let parts = PARTS
            .iter()
            .enumerate()
            .map(|(id, part)| {
                let (class, style) = match id {
                    PICK..=COPY => (w!("BUTTON"), WS_TABSTOP.0),
                    REPORT => (
                        w!("EDIT"),
                        WS_TABSTOP.0
                            | WS_BORDER.0
                            | WS_VSCROLL.0
                            | (ES_MULTILINE | ES_READONLY | ES_AUTOVSCROLL) as u32,
                    ),
                    _ => (w!("STATIC"), 0x80), // SS_NOPREFIX
                };
                unsafe {
                    CreateWindowExW(
                        Default::default(),
                        class,
                        &HSTRING::from(part.4),
                        WINDOW_STYLE(WS_CHILD.0 | WS_VISIBLE.0 | style),
                        0,
                        0,
                        0,
                        0,
                        Some(window),
                        Some(HMENU((100 + id) as *mut _)),
                        Some(instance),
                        None,
                    )
                }
                .unwrap_or_default()
            })
            .collect();
        let (orders, waiting) = channel();
        let (tell, news) = channel();
        let address = window.0 as usize;
        std::thread::spawn(move || work(&waiting, &tell, address));
        let mut panel = Panel {
            window,
            parts,
            font: HFONT::default(),
            orders,
            news,
            seconds: 0,
            found: None,
            trials: Vec::new(),
            current: 0,
        };
        panel.place(None);
        panel.enable(&[PICK]);
        panel
    }

    /// Sizes everything for the scaling of the current screen.
    fn place(&mut self, area: Option<RECT>) {
        unsafe {
            let dpi = GetDpiForWindow(self.window);
            let scale = |value: i32| value * dpi as i32 / 96;
            let mut outer = RECT {
                right: scale(SIZE.0),
                bottom: scale(SIZE.1),
                ..Default::default()
            };
            let _ = AdjustWindowRectExForDpi(&mut outer, STYLE, false, WS_EX_TOPMOST, dpi);
            let keep = if area.is_none() {
                SWP_NOMOVE
            } else {
                Default::default()
            };
            let corner = area.unwrap_or_default();
            let _ = SetWindowPos(
                self.window,
                None,
                corner.left,
                corner.top,
                outer.right - outer.left,
                outer.bottom - outer.top,
                keep | SWP_NOZORDER | SWP_NOACTIVATE,
            );
            let old = std::mem::replace(&mut self.font, font(dpi, 10, false));
            for (part, place) in self.parts.iter().zip(&PARTS) {
                let _ = SetWindowPos(
                    *part,
                    None,
                    scale(place.0),
                    scale(place.1),
                    scale(place.2),
                    scale(place.3),
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
                let handle = WPARAM(self.font.0 as usize);
                SendMessageW(*part, WM_SETFONT, Some(handle), Some(LPARAM(1)));
            }
            if !old.is_invalid() {
                let _ = DeleteObject(old.into());
            }
        }
    }

    fn write(&self, part: usize, text: &str) {
        let _ = unsafe { SetWindowTextW(self.parts[part], &HSTRING::from(text)) };
    }

    /// Leaves only these buttons active and puts the keyboard on the first one.
    fn enable(&self, active: &[usize]) {
        for (id, part) in self.parts.iter().enumerate().take(COPY + 1) {
            let _ = unsafe { EnableWindow(*part, active.contains(&id)) };
        }
        if let Some(first) = active.first() {
            let _ = unsafe { SetFocus(Some(self.parts[*first])) };
        }
    }

    fn pressed(&mut self, button: usize) {
        match button {
            PICK => {
                self.seconds = SECONDS;
                self.enable(&[]);
                self.count();
                unsafe { SetTimer(Some(self.window), 1, 1000, None) };
            }
            START => {
                let trial = |method, stage, every| Trial {
                    method,
                    stage,
                    every,
                    outcome: None,
                    answer: None,
                };
                let stages = [Stage::Visible, Stage::Covered, Stage::Minimized];
                // The second way starts slower: some games count it as the keyboard. The
                // normal speed of OpenClick comes last.
                self.trials = stages
                    .map(|stage| trial(Method::Messages, stage, 200))
                    .into_iter()
                    .chain(stages.map(|stage| trial(Method::Accessibility, stage, 500)))
                    .chain([trial(Method::Accessibility, Stage::Visible, NORMAL)])
                    .collect();
                self.current = 0;
                self.write(REPORT, "");
                self.go();
            }
            YES => self.answer("sí"),
            SOME => self.answer("solo algunos"),
            NO => self.answer("no"),
            AGAIN => self.go(),
            COPY => {
                let done = copy(self.window, &self.report());
                self.write(
                    NOTE,
                    if done {
                        "Copiado. Ahora pégalo en el chat."
                    } else {
                        "No se ha podido copiar. Selecciona el texto de abajo y pulsa Ctrl+C."
                    },
                );
            }
            _ => {}
        }
    }

    fn count(&self) {
        self.write(
            CHOSEN,
            &format!(
                "Pon tu programa delante y deja el ratón encima de lo que quieras pulsar… {}",
                self.seconds
            ),
        );
    }

    fn tick(&mut self) {
        self.seconds = self.seconds.saturating_sub(1);
        if self.seconds > 0 {
            return self.count();
        }
        let mut point = POINT::default();
        unsafe {
            let _ = KillTimer(Some(self.window), 1);
            let _ = GetCursorPos(&mut point);
        }
        self.write(CHOSEN, "Mirando qué hay en ese punto…");
        let _ = self.orders.send(Order::Pick(point));
    }

    fn go(&mut self) {
        let trial = &self.trials[self.current];
        self.enable(&[]);
        self.write(
            NOTE,
            &format!(
                "Prueba {} de {}, con la ventana {} (manera {}{}). Envío {CLICKS} clics. Mientras \
                 tanto puedes usar el ratón.",
                self.current + 1,
                self.trials.len(),
                trial.stage.name(),
                trial.method.letter(),
                trial.speed(),
            ),
        );
        let _ = self
            .orders
            .send(Order::Try(trial.method, trial.stage, trial.every));
    }

    fn hear(&mut self) {
        while let Ok(news) = self.news.try_recv() {
            match news {
                News::Picked(Ok(found)) => {
                    self.write(
                        CHOSEN,
                        &format!("Elegido: {}\r\n{}", found.program, found.title),
                    );
                    self.found = Some(found);
                    self.enable(&[START, PICK]);
                }
                News::Picked(Err(error)) => {
                    self.write(CHOSEN, &format!("{error} Vuelve a intentarlo."));
                    self.found = None;
                    self.enable(&[PICK]);
                }
                News::Tried(outcome) => {
                    let failed = outcome.error.is_some();
                    let stage = self.trials[self.current].stage;
                    self.trials[self.current].outcome = Some(outcome);
                    if failed {
                        self.answer("error");
                    } else {
                        self.write(
                            NOTE,
                            &format!(
                                "He enviado {CLICKS} clics con la ventana {}. ¿Los ha contado tu \
                                 programa?",
                                stage.name()
                            ),
                        );
                        self.enable(&[YES, SOME, NO, AGAIN]);
                    }
                }
            }
        }
    }

    fn answer(&mut self, answer: &'static str) {
        self.trials[self.current].answer = Some(answer);
        let Trial { method, stage, .. } = self.trials[self.current];
        // What does not work in plain sight will not work out of sight, nor faster.
        let hopeless = stage == Stage::Visible && matches!(answer, "no" | "error");
        self.current = match method {
            _ if !hopeless => self.current + 1,
            Method::Messages => 3,
            Method::Accessibility => self.trials.len(),
        };
        self.write(REPORT, &self.report());
        if self.current < self.trials.len() {
            return self.go();
        }
        self.write(
            NOTE,
            "Terminado. Pulsa «Copiar el resultado» y pégalo en el chat.",
        );
        self.enable(&[COPY, PICK, START]);
    }

    fn report(&self) -> String {
        let mut text = format!("Probador de OpenClick 2\r\nWindows {}\r\n", system());
        if let Some(found) = &self.found {
            let _ = write!(
                text,
                "Programa: {}\r\nVentana: {}\r\nEscala: {}\r\nControl: {}\r\n",
                found.program,
                found.classes,
                found.scaling,
                if found.accessible == "none" {
                    "ninguno".into()
                } else {
                    format!("{}, {}, {}", found.accessible, found.identity, found.size)
                }
            );
        }
        for trial in &self.trials {
            let (Some(outcome), Some(answer)) = (&trial.outcome, trial.answer) else {
                continue;
            };
            let _ = write!(
                text,
                "{}, {}{}: {} ({} enviados, {}{}{}{})\r\n",
                trial.method.letter(),
                trial.stage.name(),
                trial.speed(),
                outcome.error.as_deref().unwrap_or(answer),
                outcome.sent,
                outcome.before,
                if outcome.raised {
                    ", se puso delante"
                } else {
                    ""
                },
                if outcome.route.is_empty() { "" } else { ", " },
                outcome.route,
            );
        }
        text
    }
}

/// Keeps the target and does everything that can take time.
fn work(orders: &Receiver<Order>, tell: &Sender<News>, address: usize) {
    let panel = HWND(address as *mut _);
    let engine = Engine::new();
    let mut target = None;
    while let Ok(order) = orders.recv() {
        let news = match order {
            Order::Pick(point) => {
                let picked = engine.pick(point);
                let found = picked.as_ref().map_err(Clone::clone).map(|chosen| Found {
                    program: chosen.program.clone(),
                    title: chosen.title.clone(),
                    classes: chosen.classes.clone(),
                    scaling: chosen.scaling.clone(),
                    accessible: chosen.accessible(),
                    identity: chosen.identity(),
                    size: chosen.size.clone(),
                });
                target = picked.ok();
                News::Picked(found)
            }
            Order::Try(method, stage, every) => {
                let Some(target) = &target else { continue };
                std::thread::sleep(Duration::from_millis(1500));
                News::Tried(clicks(
                    target,
                    method,
                    stage,
                    CLICKS,
                    Duration::from_millis(every),
                    Duration::from_millis(30),
                    || unsafe {
                        // Stay above the cover.
                        let _ = SetWindowPos(
                            panel,
                            Some(HWND_TOPMOST),
                            0,
                            0,
                            0,
                            0,
                            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                        );
                    },
                ))
            }
        };
        if tell.send(news).is_err()
            || unsafe { PostMessageW(Some(panel), WM_APP, WPARAM(0), LPARAM(0)) }.is_err()
        {
            return;
        }
    }
}

fn copy(window: HWND, text: &str) -> bool {
    let wide: Vec<u16> = text.encode_utf16().chain([0]).collect();
    unsafe {
        if OpenClipboard(Some(window)).is_err() {
            return false;
        }
        let done = (|| {
            EmptyClipboard()?;
            let memory = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2)?;
            let place = GlobalLock(memory).cast::<u16>();
            if place.is_null() {
                return Err(windows::core::Error::from_thread());
            }
            place.copy_from_nonoverlapping(wide.as_ptr(), wide.len());
            let _ = GlobalUnlock(memory);
            SetClipboardData(CF_UNICODETEXT.0.into(), Some(HANDLE(memory.0)))
        })();
        let _ = CloseClipboard();
        done.is_ok()
    }
}
