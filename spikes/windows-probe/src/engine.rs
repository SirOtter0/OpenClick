//! The two ways to click in a window that is not in front.
use crate::stage::{Stage, prepare};
use std::cell::{Cell, RefCell};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{
    CloseHandle, FILETIME, HWND, LPARAM, POINT, RECT, VARIANT_TRUE, WPARAM,
};
use windows::Win32::Graphics::Gdi::{
    ClientToScreen, MONITOR_DEFAULTTONEAREST, MonitorFromWindow, ScreenToClient,
};
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
};
use windows::Win32::System::SystemInformation::{GetVersionExW, OSVERSIONINFOW};
use windows::Win32::System::Threading::{
    GetCurrentProcess, GetCurrentProcessId, GetProcessTimes, OpenProcess, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
};
use windows::Win32::System::Variant::{VARIANT, VT_BOOL, VT_I4};
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IAccessible, IUIAutomation, IUIAutomation2, IUIAutomationElement,
    IUIAutomationEventHandler, IUIAutomationEventHandler_Impl, IUIAutomationInvokePattern,
    IUIAutomationLegacyIAccessiblePattern, IUIAutomationSelectionItemPattern,
    IUIAutomationTogglePattern, IUIAutomationValuePattern, TreeScope_Descendants,
    TreeScope_Subtree, UIA_AutomationIdPropertyId, UIA_BoundingRectanglePropertyId,
    UIA_ControlTypePropertyId, UIA_DocumentControlTypeId, UIA_E_ELEMENTNOTAVAILABLE,
    UIA_E_ELEMENTNOTENABLED, UIA_EVENT_ID, UIA_Invoke_InvokedEventId, UIA_InvokePatternId,
    UIA_IsInvokePatternAvailablePropertyId, UIA_LegacyIAccessiblePatternId, UIA_PaneControlTypeId,
    UIA_SelectionItemPatternId, UIA_TogglePatternId, UIA_ValuePatternId, UIA_WindowControlTypeId,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, GetDpiForWindow, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::WindowsAndMessaging::{
    CWP_SKIPDISABLED, CWP_SKIPINVISIBLE, CWP_SKIPTRANSPARENT, ChildWindowFromPointEx, GA_ROOT,
    GetAncestor, GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowRect, GetWindowTextW,
    GetWindowThreadProcessId, IsIconic, IsWindow, PostMessageW, SMTO_ABORTIFHUNG,
    SendMessageTimeoutW, WM_LBUTTONDBLCLK, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN,
    WM_MBUTTONUP, WM_MOUSEMOVE, WM_NULL, WM_RBUTTONDOWN, WM_RBUTTONUP, WindowFromPoint,
};
use windows::core::{Interface, PWSTR, Ref, implement};

const MK_LBUTTON: usize = 1;
const MK_RBUTTON: usize = 2;
const MK_MBUTTON: usize = 16;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Method {
    /// Mouse messages, addressed to one window.
    Messages,
    /// The default action of the control, as a screen reader would call it.
    Accessibility,
}

impl Method {
    pub fn letter(self) -> &'static str {
        match self {
            Method::Messages => "A",
            Method::Accessibility => "B",
        }
    }
}

/// Only the first kind has an accessibility action.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Button {
    Left,
    Right,
    Middle,
    Double,
}

enum Action {
    Invoke(IUIAutomationInvokePattern),
    Toggle(IUIAutomationTogglePattern),
    Select(IUIAutomationSelectionItemPattern),
    Default(IUIAutomationLegacyIAccessiblePattern),
    /// The same default action, asked without Windows in between.
    Direct(IAccessible, i32),
}

type Route = (Action, &'static str);

pub struct Target {
    pub root: HWND,
    window: HWND,
    /// Offset inside `window`, in physical pixels.
    offset: POINT,
    /// The same offset in the units that the window itself works with.
    point: POINT,
    /// Ways to press the control. The first one that is not refused stays in use.
    routes: RefCell<Vec<Route>>,
    route: Cell<usize>,
    /// Identity of the control inside its window, to find it when the program draws it again.
    name: String,
    kind: i32,
    /// Size of the control and of its window.
    pub size: String,
    automation: Option<IUIAutomation>,
    /// How often the control was searched again, and the longest search.
    pub again: Cell<(u32, u128)>,
    /// The button for the first way.
    pub button: Button,
    pub title: String,
    pub program: String,
    pub classes: String,
    pub scaling: String,
}

impl Target {
    pub fn accessible(&self) -> &'static str {
        self.routes
            .borrow()
            .get(self.route.get())
            .map_or("none", |(_, name)| name)
    }

    /// What the program tells about the control: its type and its name for machines.
    pub fn identity(&self) -> String {
        format!("{} {}", self.kind, self.name)
    }

    /// Leaves one route, to measure it alone.
    pub fn only(&mut self, name: &str) {
        self.routes.get_mut().retain(|(_, other)| *other == name);
    }

    /// Looks inside the window, because something else can stand in front of it.
    fn search(&self) -> Option<Vec<Route>> {
        let automation = self.automation.as_ref()?;
        let mut yes = VARIANT::default();
        let mut place = self.offset;
        unsafe {
            (*yes.Anonymous.Anonymous).vt = VT_BOOL;
            (*yes.Anonymous.Anonymous).Anonymous.boolVal = VARIANT_TRUE;
            let _ = ClientToScreen(self.window, &mut place);
            let can = automation
                .CreatePropertyCondition(UIA_IsInvokePatternAvailablePropertyId, &yes)
                .ok()?;
            let ask = automation.CreateCacheRequest().ok()?;
            for property in [
                UIA_BoundingRectanglePropertyId,
                UIA_AutomationIdPropertyId,
                UIA_ControlTypePropertyId,
            ] {
                ask.AddProperty(property).ok()?;
            }
            let mut best: Option<(i64, IUIAutomationElement)> = None;
            for window in [self.window, self.root] {
                let Ok(all) = automation
                    .ElementFromHandle(window)
                    .and_then(|top| top.FindAllBuildCache(TreeScope_Descendants, &can, &ask))
                else {
                    continue;
                };
                for at in 0..all.Length().unwrap_or(0) {
                    let Ok(one) = all.GetElement(at) else {
                        continue;
                    };
                    if one.CachedControlType().map_or(0, |kind| kind.0) != self.kind {
                        continue;
                    }
                    let area = one.CachedBoundingRectangle().unwrap_or_default();
                    let same = !self.name.is_empty()
                        && one.CachedAutomationId().is_ok_and(|name| name == self.name);
                    let inside = (area.left..area.right).contains(&place.x)
                        && (area.top..area.bottom).contains(&place.y);
                    if !same && !(self.name.is_empty() && inside) {
                        continue;
                    }
                    let size =
                        i64::from(area.right - area.left) * i64::from(area.bottom - area.top);
                    if best.as_ref().is_none_or(|(other, _)| size < *other) {
                        best = Some((size, one));
                    }
                }
                if best.is_some() {
                    break;
                }
            }
            best.map(|(_, found)| routes_of(&found))
                .filter(|routes| !routes.is_empty())
        }
    }
}

pub struct Engine {
    automation: Option<IUIAutomation>,
}

impl Engine {
    /// Call it on the thread that will do the work.
    pub fn new() -> Self {
        let automation = unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            CoCreateInstance::<_, IUIAutomation>(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).ok()
        };
        if let Some(second) = automation
            .as_ref()
            .and_then(|a| a.cast::<IUIAutomation2>().ok())
        {
            unsafe {
                // Otherwise every action takes the keyboard away from the person.
                let _ = second.SetAutoSetFocus(false);
                // A program that does not answer must not block the probe for long.
                let _ = second.SetTransactionTimeout(3000);
            }
        }
        Engine { automation }
    }

    pub fn pick(&self, screen: POINT) -> Result<Target, String> {
        unsafe {
            let hit = WindowFromPoint(screen);
            if hit.is_invalid() {
                return Err("No hay ninguna ventana en ese punto.".into());
            }
            let root = GetAncestor(hit, GA_ROOT);
            let mut process = 0;
            GetWindowThreadProcessId(root, Some(&mut process));
            if process == GetCurrentProcessId() {
                return Err(
                    "Ese punto está en este probador. Pon el ratón sobre tu programa.".into(),
                );
            }
            let window = deepest(hit, screen);
            let mut offset = screen;
            let _ = ScreenToClient(window, &mut offset);
            // A program that does not know about scaling works with smaller numbers.
            let own = GetDpiForWindow(window).max(1);
            let (mut monitor, mut other) = (96, 96);
            let _ = GetDpiForMonitor(
                MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST),
                MDT_EFFECTIVE_DPI,
                &mut monitor,
                &mut other,
            );
            let units =
                |value: i32| (i64::from(value) * i64::from(own) / i64::from(monitor)) as i32;
            let (routes, name, kind, area) = self.control_at(screen);
            let mut whole = RECT::default();
            let _ = GetWindowRect(root, &mut whole);
            let shape =
                |area: RECT| format!("{}x{}", area.right - area.left, area.bottom - area.top);
            Ok(Target {
                root,
                window,
                offset,
                point: POINT {
                    x: units(offset.x),
                    y: units(offset.y),
                },
                routes: RefCell::new(routes),
                name,
                kind,
                size: format!("{} de {}", shape(area), shape(whole)),
                automation: self.automation.clone(),
                again: Cell::new((0, 0)),
                route: Cell::new(0),
                button: Button::Left,
                title: text(root),
                program: program(process),
                classes: if root == window {
                    class(root)
                } else {
                    format!("{} > {}", class(root), class(window))
                },
                scaling: format!("{own}/{monitor}"),
            })
        }
    }

    /// Some programs tell when they have carried out a press.
    pub fn listen(&self, target: &Target) -> Option<Arc<Heard>> {
        let automation = self.automation.as_ref()?;
        let heard = Arc::new(Heard::default());
        let listener: IUIAutomationEventHandler = Listener(heard.clone()).into();
        unsafe {
            let window = automation.ElementFromHandle(target.root).ok()?;
            automation
                .AddAutomationEventHandler(
                    UIA_Invoke_InvokedEventId,
                    &window,
                    TreeScope_Subtree,
                    None,
                    &listener,
                )
                .ok()?;
        }
        Some(heard)
    }

    /// The address of the page at that point, as its browser tells it to a screen reader.
    pub fn page_at(&self, screen: POINT) -> Option<String> {
        let automation = self.automation.as_ref()?;
        unsafe {
            let mut element = automation.ElementFromPoint(screen).ok()?;
            let walker = automation.ControlViewWalker().ok()?;
            for _ in 0..64 {
                if element.CurrentControlType().ok()? == UIA_DocumentControlTypeId {
                    let page: IUIAutomationValuePattern =
                        element.GetCurrentPatternAs(UIA_ValuePatternId).ok()?;
                    return Some(String::from_utf16_lossy(&page.CurrentValue().ok()?));
                }
                element = walker.GetParentElement(&element).ok()?;
            }
        }
        None
    }

    fn control_at(&self, screen: POINT) -> (Vec<Route>, String, i32, RECT) {
        let nothing = (Vec::new(), String::new(), 0, RECT::default());
        let Some(automation) = &self.automation else {
            return nothing;
        };
        // Browsers build their accessibility tree only after the first question. Until then
        // Firefox answers with its own window, which even claims that it can be pressed. Older
        // Chromium wakes up only when somebody also asks that window and those around it.
        for attempt in 0..8 {
            if attempt > 0 {
                std::thread::sleep(Duration::from_millis(500));
            }
            let Ok(mut element) = (unsafe { automation.ElementFromPoint(screen) }) else {
                continue;
            };
            let Ok(walker) = (unsafe { automation.ControlViewWalker() }) else {
                continue;
            };
            let mut inside = true;
            for _ in 0..4 {
                let kind = unsafe { element.CurrentControlType() }.unwrap_or_default();
                let whole = [
                    UIA_WindowControlTypeId,
                    UIA_DocumentControlTypeId,
                    UIA_PaneControlTypeId,
                ];
                inside &= !whole.contains(&kind);
                let routes = routes_of(&element);
                if inside && !routes.is_empty() {
                    let name = unsafe { element.CurrentAutomationId() };
                    return (
                        routes,
                        name.map(|text| String::from_utf16_lossy(&text))
                            .unwrap_or_default(),
                        kind.0,
                        unsafe { element.CurrentBoundingRectangle() }.unwrap_or_default(),
                    );
                }
                match unsafe { walker.GetParentElement(&element) } {
                    Ok(parent) => element = parent,
                    Err(_) => break,
                }
            }
        }
        nothing
    }
}

#[derive(Default)]
pub struct Heard {
    pub times: AtomicU32,
    pub last: Mutex<Option<Instant>>,
}

#[implement(IUIAutomationEventHandler)]
struct Listener(Arc<Heard>);

impl IUIAutomationEventHandler_Impl for Listener_Impl {
    fn HandleAutomationEvent(
        &self,
        _: Ref<IUIAutomationElement>,
        _: UIA_EVENT_ID,
    ) -> windows::core::Result<()> {
        self.0.times.fetch_add(1, Ordering::Relaxed);
        if let Ok(mut last) = self.0.last.lock() {
            *last = Some(Instant::now());
        }
        Ok(())
    }
}

fn routes_of(element: &IUIAutomationElement) -> Vec<Route> {
    let mut routes: Vec<Route> = Vec::new();
    unsafe {
        if let Ok(found) = element.GetCurrentPatternAs(UIA_InvokePatternId) {
            routes.push((Action::Invoke(found), "invoke"));
        }
        if let Ok(found) = element.GetCurrentPatternAs(UIA_TogglePatternId) {
            routes.push((Action::Toggle(found), "toggle"));
        }
        if let Ok(found) = element.GetCurrentPatternAs(UIA_SelectionItemPatternId) {
            routes.push((Action::Select(found), "select"));
        }
        let Ok(found) = element.GetCurrentPatternAs::<IUIAutomationLegacyIAccessiblePattern>(
            UIA_LegacyIAccessiblePatternId,
        ) else {
            return routes;
        };
        if found
            .CurrentDefaultAction()
            .is_ok_and(|name| !name.is_empty())
        {
            let direct = found.GetIAccessible().ok().zip(found.CurrentChildId().ok());
            routes.push((Action::Default(found), "default"));
            if let Some((control, child)) = direct {
                routes.push((Action::Direct(control, child), "direct"));
            }
        }
    }
    routes
}

pub struct Outcome {
    pub sent: u32,
    pub error: Option<String>,
    pub before: String,
    pub after: String,
    /// The program came to the front by itself.
    pub raised: bool,
    pub pointer_moved: bool,
    pub milliseconds: u128,
    /// The route of the second way that was in use at the end.
    pub route: &'static str,
}

/// Prepares the scene, sends the clicks at a steady pace and puts everything back.
/// `ready` runs once, when the scene is set.
pub fn run(
    target: &Target,
    method: Method,
    stage: Stage,
    count: u32,
    every: Duration,
    hold: Duration,
    ready: impl FnOnce(),
) -> Outcome {
    let mut outcome = Outcome {
        sent: 0,
        error: None,
        before: String::new(),
        after: String::new(),
        raised: false,
        pointer_moved: false,
        milliseconds: 0,
        route: "",
    };
    let scene = match prepare(target.root, stage) {
        Ok(scene) => scene,
        Err(error) => {
            outcome.error = Some(error);
            return outcome;
        }
    };
    ready();
    outcome.before = state(target);
    let pointer = cursor();
    let front = in_front(target.root);
    let start = Instant::now();
    for step in 0..count {
        if let Some(rest) = (every * step).checked_sub(start.elapsed()) {
            std::thread::sleep(rest);
        }
        if let Err(error) = click(target, method, hold) {
            outcome.error = Some(error);
            break;
        }
        outcome.sent += 1;
        outcome.raised |= !front && in_front(target.root);
        outcome.pointer_moved |= cursor() != pointer;
    }
    outcome.milliseconds = start.elapsed().as_millis();
    // A program can come to the front a little after the click.
    std::thread::sleep(Duration::from_millis(300));
    outcome.raised |= !front && in_front(target.root);
    outcome.after = state(target);
    if method == Method::Accessibility {
        outcome.route = target.accessible();
    }
    drop(scene);
    outcome
}

/// A control of the window can hold the front too.
fn in_front(root: HWND) -> bool {
    unsafe { GetAncestor(GetForegroundWindow(), GA_ROOT) == root }
}

fn cursor() -> (i32, i32) {
    let mut point = POINT::default();
    let _ = unsafe { GetCursorPos(&mut point) };
    (point.x, point.y)
}

fn click(target: &Target, method: Method, hold: Duration) -> Result<(), String> {
    match method {
        Method::Messages => by_messages(target, hold),
        Method::Accessibility => by_accessibility(target),
    }
}

fn by_messages(target: &Target, hold: Duration) -> Result<(), String> {
    let window = target.window;
    let place =
        LPARAM(((target.point.y as u16 as u32) << 16 | u32::from(target.point.x as u16)) as isize);
    unsafe {
        if !IsWindow(Some(window)).as_bool() {
            return Err("La ventana ya no existe.".into());
        }
        // Wait until the earlier clicks have been handled, so that none pile up.
        let mut answer = 0;
        let sent = SendMessageTimeoutW(
            window,
            WM_NULL,
            WPARAM(0),
            LPARAM(0),
            SMTO_ABORTIFHUNG,
            1000,
            Some(&mut answer),
        );
        if sent.0 == 0 {
            return Err(reason(windows::core::Error::from_thread()));
        }
        let post = |message, keys| {
            PostMessageW(Some(window), message, WPARAM(keys), place).map_err(reason)
        };
        let (down, up, held) = match target.button {
            Button::Left | Button::Double => (WM_LBUTTONDOWN, WM_LBUTTONUP, MK_LBUTTON),
            Button::Right => (WM_RBUTTONDOWN, WM_RBUTTONUP, MK_RBUTTON),
            Button::Middle => (WM_MBUTTONDOWN, WM_MBUTTONUP, MK_MBUTTON),
        };
        post(WM_MOUSEMOVE, 0)?;
        post(down, held)?;
        std::thread::sleep(hold);
        post(up, 0)?;
        if target.button == Button::Double {
            post(WM_LBUTTONDBLCLK, held)?;
            std::thread::sleep(hold);
            post(up, 0)?;
        }
        Ok(())
    }
}

fn by_accessibility(target: &Target) -> Result<(), String> {
    let mut result = press(target);
    if !matches!(&result, Err(Some(error)) if gone(error)) {
        return result.map_err(explain);
    }
    // The program has drawn the control again. The old one took no press.
    let start = Instant::now();
    for _ in 0..20 {
        if let Some(routes) = target.search() {
            target.routes.replace(routes);
            target.route.set(0);
            result = press(target);
            if result.is_ok() {
                let (times, longest) = target.again.get();
                let took = start.elapsed().as_millis();
                target.again.set((times + 1, longest.max(took)));
                return Ok(());
            }
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    result.map_err(explain)
}

fn explain(error: Option<windows::core::Error>) -> String {
    error.map_or(
        "En ese punto no hay ningún control que se pueda pulsar así.".into(),
        reason,
    )
}

/// The object behind the control no longer exists, or its program has let go of it.
fn gone(error: &windows::core::Error) -> bool {
    matches!(
        error.code().0 as u32,
        UIA_E_ELEMENTNOTAVAILABLE | 0x8000_4005 | 0x8004_01FD | 0x8001_0108
    )
}

fn press(target: &Target) -> Result<(), Option<windows::core::Error>> {
    let mut refused = None;
    let routes = target.routes.borrow();
    for (at, (action, _)) in routes.iter().enumerate().skip(target.route.get()) {
        let done = unsafe {
            match action {
                Action::Invoke(control) => control.Invoke(),
                Action::Toggle(control) => control.Toggle(),
                Action::Select(control) => control.Select(),
                Action::Default(control) => control.DoDefaultAction(),
                Action::Direct(control, child) => {
                    let mut which = VARIANT::default();
                    (*which.Anonymous.Anonymous).vt = VT_I4;
                    (*which.Anonymous.Anonymous).Anonymous.lVal = *child;
                    control.accDoDefaultAction(&which)
                }
            }
        };
        match done {
            Ok(()) => {
                target.route.set(at);
                return Ok(());
            }
            // Refused before pressing, so another route cannot press twice.
            Err(error) if error.code().0 as u32 == UIA_E_ELEMENTNOTENABLED => refused = Some(error),
            Err(error) => return Err(Some(error)),
        }
    }
    Err(refused)
}

fn reason(error: windows::core::Error) -> String {
    match error.code().0 as u32 {
        0x8007_0005 => "El programa se ejecuta como administrador y no acepta los clics.".into(),
        UIA_E_ELEMENTNOTENABLED => "El control está desactivado.".into(),
        UIA_E_ELEMENTNOTAVAILABLE => "El control ya no existe. Elige otra vez el punto.".into(),
        code => format!("El programa no contesta ({code:08X})."),
    }
}

/// How the window stands while the clicks arrive.
fn state(target: &Target) -> String {
    unsafe {
        if !IsWindow(Some(target.root)).as_bool() {
            return "cerrada".into();
        }
        if IsIconic(target.root).as_bool() {
            return "minimizada".into();
        }
        let mine = |point| GetAncestor(WindowFromPoint(point), GA_ROOT) == target.root;
        let mut area = RECT::default();
        let _ = GetWindowRect(target.root, &mut area);
        let step = |from: i32, to: i32, n: i32| from + (to - from) * (2 * n + 1) / 24;
        let seen = (0..12)
            .flat_map(|x| (0..12).map(move |y| (x, y)))
            .any(|(x, y)| {
                mine(POINT {
                    x: step(area.left, area.right, x),
                    y: step(area.top, area.bottom, y),
                })
            });
        let mut place = target.offset;
        let _ = ClientToScreen(target.window, &mut place);
        let sight = match (seen, mine(place)) {
            (_, true) => "a la vista",
            (true, false) => "tapada en ese punto",
            (false, false) => "tapada del todo",
        };
        let depth = if in_front(target.root) {
            "delante"
        } else {
            "detrás"
        };
        format!("{sight}, {depth}")
    }
}

fn deepest(mut window: HWND, screen: POINT) -> HWND {
    loop {
        let mut point = screen;
        let child = unsafe {
            let _ = ScreenToClient(window, &mut point);
            ChildWindowFromPointEx(
                window,
                point,
                CWP_SKIPINVISIBLE | CWP_SKIPDISABLED | CWP_SKIPTRANSPARENT,
            )
        };
        if child.is_invalid() || child == window {
            return window;
        }
        window = child;
    }
}

fn class(window: HWND) -> String {
    let mut buffer = [0; 256];
    let length = unsafe { GetClassNameW(window, &mut buffer) };
    String::from_utf16_lossy(&buffer[..length.max(0) as usize])
}

fn text(window: HWND) -> String {
    let mut buffer = [0; 256];
    let length = unsafe { GetWindowTextW(window, &mut buffer) };
    String::from_utf16_lossy(&buffer[..length.max(0) as usize])
}

fn program(process: u32) -> String {
    unsafe {
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process) else {
            return "?".into();
        };
        let mut buffer = [0; 1024];
        let mut length = buffer.len() as u32;
        let found = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buffer.as_mut_ptr()),
            &mut length,
        );
        let _ = CloseHandle(handle);
        if found.is_err() {
            return "?".into();
        }
        // The folder can hold the name of the user, so keep only the file.
        let path = String::from_utf16_lossy(&buffer[..length as usize]);
        path.rsplit('\\').next().unwrap_or("?").to_owned()
    }
}

/// Processor time that this program has used, in milliseconds.
pub fn effort() -> u64 {
    let mut times = [FILETIME::default(); 4];
    let [born, ended, kernel, user] = &mut times;
    let _ = unsafe { GetProcessTimes(GetCurrentProcess(), born, ended, kernel, user) };
    let value = |time: &FILETIME| {
        (u64::from(time.dwHighDateTime) << 32 | u64::from(time.dwLowDateTime)) / 10_000
    };
    value(kernel) + value(user)
}

pub fn system() -> String {
    let mut version = OSVERSIONINFOW {
        dwOSVersionInfoSize: size_of::<OSVERSIONINFOW>() as u32,
        ..Default::default()
    };
    #[allow(deprecated)]
    let _ = unsafe { GetVersionExW(&mut version) };
    format!(
        "{}.{}.{}",
        version.dwMajorVersion, version.dwMinorVersion, version.dwBuildNumber
    )
}
