//! signs watch X Y SECONDS: prints twice a second what Windows tells about the page there.
//! signs scale PERCENT: changes the scaling of the first screen. signs hotkey: takes Ctrl+Shift+F8.
//! signs dark SECONDS: turns the screen off for that long and prints what Windows tells about it.
use std::ffi::c_void;
use std::time::{Duration, Instant};
use windows::Win32::Devices::Display::{
    DISPLAYCONFIG_DEVICE_INFO_HEADER, DISPLAYCONFIG_DEVICE_INFO_TYPE, DisplayConfigGetDeviceInfo,
    DisplayConfigSetDeviceInfo, GetDisplayConfigBufferSizes, QDC_ONLY_ACTIVE_PATHS,
    QueryDisplayConfig,
};
use windows::Win32::Foundation::{HANDLE, HWND, LPARAM, POINT, RECT, TRUE, WPARAM};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
use windows::Win32::Graphics::Gdi::{
    CombineRgn, CreateRectRgn, DeleteObject, GetRgnBox, NULLREGION, RGN_DIFF, ScreenToClient,
};
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
};
use windows::Win32::System::Power::{
    DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS, POWERBROADCAST_SETTING, PowerSettingRegisterNotification,
};
use windows::Win32::System::StationsAndDesktops::{
    CloseDesktop, DESKTOP_CONTROL_FLAGS, DESKTOP_READOBJECTS, GetUserObjectInformationW,
    OpenInputDesktop, UOI_NAME,
};
use windows::Win32::System::SystemServices::GUID_CONSOLE_DISPLAY_STATE;
use windows::Win32::System::Variant::{VARIANT, VT_I4};
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation, IUIAutomationElement, IUIAutomationLegacyIAccessiblePattern,
    IUIAutomationSelectionItemPattern, IUIAutomationValuePattern, TreeScope_Descendants,
    UIA_ControlTypePropertyId, UIA_DocumentControlTypeId, UIA_InvokePatternId,
    UIA_LegacyIAccessiblePatternId, UIA_SelectionItemPatternId, UIA_TabItemControlTypeId,
    UIA_ValuePatternId,
};
use windows::Win32::UI::HiDpi::{
    DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, GetDpiForSystem, GetDpiForWindow,
    SetProcessDpiAwarenessContext,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{MOD_CONTROL, MOD_SHIFT, RegisterHotKey, VK_F8};
use windows::Win32::UI::WindowsAndMessaging::{
    CWP_SKIPDISABLED, CWP_SKIPINVISIBLE, CWP_SKIPTRANSPARENT, ChildWindowFromPointEx,
    DEVICE_NOTIFY_CALLBACK, EnumWindows, GA_PARENT, GA_ROOT, GWL_EXSTYLE, GWL_STYLE, GetAncestor,
    GetClassNameW, GetWindowLongPtrW, GetWindowRect, HWND_BROADCAST, IsIconic, IsWindowVisible,
    PostMessageW, SC_MONITORPOWER, SendNotifyMessageW, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE,
    WM_SYSCOMMAND, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_POPUP, WindowFromPoint,
};
use windows::core::{BOOL, PWSTR};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let number = |at: usize| {
        args.get(at)
            .and_then(|text| text.parse::<i32>().ok())
            .unwrap_or(0)
    };
    let _ = unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
    match args.first().map(String::as_str) {
        Some("watch") => watch(
            POINT {
                x: number(1),
                y: number(2),
            },
            number(3),
        ),
        Some("scale") => scale(number(1)),
        Some("hotkey") => {
            let taken =
                unsafe { RegisterHotKey(None, 1, MOD_CONTROL | MOD_SHIFT, u32::from(VK_F8.0)) };
            println!("hotkey {}", taken.is_ok());
            std::thread::sleep(Duration::from_secs(60));
        }
        Some("dark") => dark(number(1)),
        _ => println!("watch, scale, hotkey or dark"),
    }
}

/// 0 is off, 1 on and 2 dimmed.
unsafe extern "system" fn screen_changed(_: *const c_void, _: u32, setting: *const c_void) -> u32 {
    let state = unsafe { (*setting.cast::<POWERBROADCAST_SETTING>()).Data[0] };
    println!("screen state {state}");
    0
}

fn dark(seconds: i32) {
    let told = DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS {
        Callback: Some(screen_changed),
        Context: std::ptr::null_mut(),
    };
    let mut handle = std::ptr::null_mut();
    let screen = |state: isize| {
        let order = WPARAM(SC_MONITORPOWER as usize);
        let _ = unsafe { SendNotifyMessageW(HWND_BROADCAST, WM_SYSCOMMAND, order, LPARAM(state)) };
    };
    let registered = unsafe {
        PowerSettingRegisterNotification(
            &GUID_CONSOLE_DISPLAY_STATE,
            DEVICE_NOTIFY_CALLBACK,
            HANDLE((&raw const told) as *mut c_void),
            &mut handle,
        )
    };
    println!("registered {}", registered.0);
    std::thread::sleep(Duration::from_secs(1));
    println!("turning the screen off");
    screen(2);
    std::thread::sleep(Duration::from_secs(seconds as u64));
    println!("turning it on");
    screen(-1);
    std::thread::sleep(Duration::from_secs(2));
}

fn input_desktop() -> String {
    unsafe {
        match OpenInputDesktop(DESKTOP_CONTROL_FLAGS(0), false, DESKTOP_READOBJECTS) {
            Err(error) => format!("{:08X}", error.code().0),
            Ok(desk) => {
                let mut name = [0u16; 64];
                let _ = GetUserObjectInformationW(
                    windows::Win32::Foundation::HANDLE(desk.0),
                    UOI_NAME,
                    Some(name.as_mut_ptr().cast()),
                    128,
                    None,
                );
                let _ = CloseDesktop(desk);
                PWSTR(name.as_mut_ptr()).to_string().unwrap_or_default()
            }
        }
    }
}

fn cloaked(window: HWND) -> u32 {
    let mut value = 0u32;
    let _ = unsafe { DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&raw mut value).cast(), 4) };
    value
}

struct Above {
    root: HWND,
    strict: bool,
    rects: Vec<RECT>,
    done: bool,
}

/// How much of the window no other window covers, as Chromium works it out.
fn in_sight(root: HWND, strict: bool) -> bool {
    extern "system" fn each(window: HWND, data: LPARAM) -> BOOL {
        let above = unsafe { &mut *(data.0 as *mut Above) };
        if window == above.root {
            above.done = true;
            return BOOL(0);
        }
        unsafe {
            let style = GetWindowLongPtrW(window, GWL_EXSTYLE) as u32;
            let mut clear = style & (WS_EX_TRANSPARENT.0 | WS_EX_LAYERED.0) != 0;
            if above.strict {
                let mut class = [0; 64];
                let length = GetClassNameW(window, &mut class).max(0) as usize;
                let class = String::from_utf16_lossy(&class[..length]);
                let bar = class == "Shell_TrayWnd";
                let popup = GetWindowLongPtrW(window, GWL_STYLE) as u32 & WS_POPUP.0 != 0;
                clear |= style & WS_EX_TOOLWINDOW.0 != 0 && !bar;
                clear |= popup && !bar && !class.starts_with("Chrome_WidgetWin_");
            }
            if !clear
                && IsWindowVisible(window).as_bool()
                && !IsIconic(window).as_bool()
                && cloaked(window) == 0
            {
                let mut area = RECT::default();
                let _ = GetWindowRect(window, &mut area);
                above.rects.push(area);
            }
        }
        TRUE
    }
    let mut above = Above {
        root,
        strict,
        rects: Vec::new(),
        done: false,
    };
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM((&raw mut above) as isize));
        if !above.done {
            return false;
        }
        let mut area = RECT::default();
        let _ = GetWindowRect(root, &mut area);
        let left = CreateRectRgn(area.left, area.top, area.right, area.bottom);
        for one in &above.rects {
            let other = CreateRectRgn(one.left, one.top, one.right, one.bottom);
            CombineRgn(Some(left), Some(left), Some(other), RGN_DIFF);
            let _ = DeleteObject(other.into());
        }
        let mut rest = RECT::default();
        let seen = GetRgnBox(left, &mut rest) != NULLREGION;
        let _ = DeleteObject(left.into());
        seen
    }
}

fn address(page: &IUIAutomationElement) -> String {
    let value = unsafe {
        page.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId)
            .and_then(|value| value.CurrentValue())
    };
    // Only the last part: the address is of the check's own page.
    value.map_or_else(
        |error| format!("{:08X}", error.code().0),
        |text| {
            let text = String::from_utf16_lossy(&text);
            text.rsplit('/').nth(1).unwrap_or("").to_owned()
        },
    )
}

/// The tab in front, found through the pattern that says so.
fn selected_tab(
    automation: &IUIAutomation,
    root: HWND,
) -> Option<IUIAutomationSelectionItemPattern> {
    unsafe {
        let mut kind = VARIANT::default();
        (*kind.Anonymous.Anonymous).vt = VT_I4;
        (*kind.Anonymous.Anonymous).Anonymous.lVal = UIA_TabItemControlTypeId.0;
        let tabs = automation
            .CreatePropertyCondition(UIA_ControlTypePropertyId, &kind)
            .ok()?;
        let all = automation
            .ElementFromHandle(root)
            .ok()?
            .FindAll(TreeScope_Descendants, &tabs)
            .ok()?;
        println!("{} tabs", all.Length().unwrap_or(-1));
        (0..all.Length().ok()?).find_map(|at| {
            let one: IUIAutomationSelectionItemPattern = all
                .GetElement(at)
                .ok()?
                .GetCurrentPatternAs(UIA_SelectionItemPatternId)
                .ok()?;
            one.CurrentIsSelected().ok()?.as_bool().then_some(one)
        })
    }
}

/// The state in the older interface: 0x8000 invisible, 0x10000 off screen.
fn state_of(page: &IUIAutomationElement) -> String {
    let state = unsafe {
        page.GetCurrentPatternAs::<IUIAutomationLegacyIAccessiblePattern>(
            UIA_LegacyIAccessiblePatternId,
        )
        .and_then(|old| old.CurrentState())
    };
    state.map_or_else(
        |error| format!("{:08X}", error.code().0),
        |bits| format!("{bits:X}"),
    )
}

/// The page that Windows finds at the point on the screen.
fn page_at(automation: &IUIAutomation, at: POINT) -> String {
    unsafe {
        let Ok(mut element) = automation.ElementFromPoint(at) else {
            return "nothing".into();
        };
        let Ok(walker) = automation.ControlViewWalker() else {
            return "nothing".into();
        };
        for _ in 0..64 {
            if element.CurrentControlType().unwrap_or_default() == UIA_DocumentControlTypeId {
                return address(&element);
            }
            let Ok(parent) = walker.GetParentElement(&element) else {
                break;
            };
            element = parent;
        }
        "no page".into()
    }
}

fn deepest(at: POINT) -> HWND {
    unsafe {
        let mut window = WindowFromPoint(at);
        loop {
            let mut inside = at;
            let _ = ScreenToClient(window, &mut inside);
            let skip = CWP_SKIPINVISIBLE | CWP_SKIPDISABLED | CWP_SKIPTRANSPARENT;
            let child = ChildWindowFromPointEx(window, inside, skip);
            if child.is_invalid() || child == window {
                return window;
            }
            window = child;
        }
    }
}

fn class_of(window: HWND) -> String {
    let mut class = [0; 64];
    let length = unsafe { GetClassNameW(window, &mut class) }.max(0) as usize;
    String::from_utf16_lossy(&class[..length])
}

/// Three clicks for one window, wherever it is.
fn post(window: HWND, at: POINT) {
    let place = LPARAM(((at.y as u16 as isize) << 16) | at.x as u16 as isize);
    for _ in 0..3 {
        for (message, keys) in [(WM_MOUSEMOVE, 0), (WM_LBUTTONDOWN, 1), (WM_LBUTTONUP, 0)] {
            let _ = unsafe { PostMessageW(Some(window), message, WPARAM(keys), place) };
            std::thread::sleep(Duration::from_millis(30));
        }
        std::thread::sleep(Duration::from_millis(60));
    }
}

/// How many steps lead from the page to its window, if any.
fn climb(automation: &IUIAutomation, page: &IUIAutomationElement, root: HWND) -> String {
    unsafe {
        let from = Instant::now();
        let walker = automation.RawViewWalker().expect("walker");
        let mut at = page.clone();
        for step in 1..40 {
            match walker.GetParentElement(&at) {
                Err(error) => return format!("ends at {step} {:08X}", error.code().0),
                Ok(parent) => at = parent,
            }
            if at.CurrentNativeWindowHandle().unwrap_or_default() == root {
                let _ = from;
                return step.to_string();
            }
        }
        "never".to_owned()
    }
}

fn watch(at: POINT, seconds: i32) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let automation: IUIAutomation =
            CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).expect("automation");
        let root = GetAncestor(WindowFromPoint(at), GA_ROOT);
        let mut class = [0; 64];
        let length = GetClassNameW(root, &mut class).max(0) as usize;
        println!(
            "class {} dpi {} system {}",
            String::from_utf16_lossy(&class[..length]),
            GetDpiForWindow(root),
            GetDpiForSystem()
        );
        let mut found: Option<(IUIAutomationElement, IUIAutomationElement)> = None;
        for _ in 0..20 {
            let walker = automation.ControlViewWalker().expect("walker");
            let Ok(control) = automation.ElementFromPoint(at) else {
                continue;
            };
            let pressable = control.GetCurrentPattern(UIA_InvokePatternId).is_ok();
            let mut page = control.clone();
            for _ in 0..64 {
                if page.CurrentControlType().unwrap_or_default() == UIA_DocumentControlTypeId {
                    if pressable {
                        found = Some((control.clone(), page.clone()));
                    }
                    break;
                }
                let Ok(parent) = walker.GetParentElement(&page) else {
                    break;
                };
                page = parent;
            }
            if found.is_some() {
                break;
            }
            std::thread::sleep(Duration::from_millis(500));
        }
        let Some((control, page)) = found else {
            println!("no page at that point");
            return;
        };
        let mut document = VARIANT::default();
        (*document.Anonymous.Anonymous).vt = VT_I4;
        (*document.Anonymous.Anonymous).Anonymous.lVal = UIA_DocumentControlTypeId.0;
        let is_page = automation
            .CreatePropertyCondition(UIA_ControlTypePropertyId, &document)
            .expect("condition");
        let child = deepest(at);
        let mut inside = at;
        let _ = ScreenToClient(child, &mut inside);
        println!("child {}", class_of(child));
        let mut posted = false;
        // Firefox keeps every page in one window. What tells which one is in front?
        let tab = selected_tab(&automation, root);
        println!("a tab was found: {}", tab.is_some());
        let start = Instant::now();
        let mut last = String::new();
        while start.elapsed() < Duration::from_secs(seconds as u64) {
            let text = |value: windows::core::Result<BOOL>| {
                value.map_or_else(
                    |error| format!("{:08X}", error.code().0),
                    |yes| yes.as_bool().to_string(),
                )
            };
            let cheap = Instant::now();
            let offscreen = text(page.CurrentIsOffscreen());
            let cheap = cheap.elapsed().as_micros();
            let search = Instant::now();
            let front = automation
                .ElementFromHandle(root)
                .and_then(|top| top.FindFirst(TreeScope_Descendants, &is_page));
            let same = front.as_ref().map_or("none".to_owned(), |front| {
                let same = automation.CompareElements(front, &page);
                format!("{} same {}", address(front), text(same))
            });
            let search = search.elapsed().as_micros();
            let firefox = format!(
                "tab {} state {} area {} at the point {}",
                tab.as_ref()
                    .map_or("none".to_owned(), |tab| text(tab.CurrentIsSelected())),
                state_of(&page),
                page.CurrentBoundingRectangle().map_or_else(
                    |error| format!("{:08X}", error.code().0),
                    |area| format!(
                        "{},{} {}x{}",
                        area.left,
                        area.top,
                        area.right - area.left,
                        area.bottom - area.top
                    )
                ),
                page_at(&automation, at),
            );
            let now = format!(
                "{firefox} | iconic {} cloaked {} desk {} sight {} rules {} up {} child {} in {} | control off {} page off {offscreen} page {} | front {same}",
                IsIconic(root).as_bool(),
                cloaked(root),
                input_desktop(),
                in_sight(root, false),
                in_sight(root, true),
                climb(&automation, &page, root),
                IsWindowVisible(child).as_bool(),
                class_of(GetAncestor(child, GA_PARENT)),
                text(control.CurrentIsOffscreen()),
                address(&page),
            );
            if now != last {
                println!(
                    "{:6} ms: {now} [{cheap} us, {search} us]",
                    start.elapsed().as_millis()
                );
                last = now.clone();
            }
            let behind = now.starts_with("tab false");
            if behind && !posted {
                posted = true;
                std::thread::sleep(Duration::from_millis(1500));
                println!("three clicks for the child while another tab is in front");
                post(child, inside);
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }
}

#[repr(C)]
struct Scale {
    header: DISPLAYCONFIG_DEVICE_INFO_HEADER,
    values: [i32; 3],
}

fn scale(percent: i32) {
    const STEPS: [i32; 12] = [100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];
    unsafe {
        let (mut paths, mut modes) = (0, 0);
        let _ = GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut paths, &mut modes);
        let mut path = vec![Default::default(); paths as usize];
        let mut mode = vec![Default::default(); modes as usize];
        let _ = QueryDisplayConfig(
            QDC_ONLY_ACTIVE_PATHS,
            &mut paths,
            path.as_mut_ptr(),
            &mut modes,
            mode.as_mut_ptr(),
            None,
        );
        println!("{paths} screens");
        let Some(first) = path.first() else { return };
        let mut now = Scale {
            header: DISPLAYCONFIG_DEVICE_INFO_HEADER {
                // Not documented: the settings of Windows use it.
                r#type: DISPLAYCONFIG_DEVICE_INFO_TYPE(-3),
                size: size_of::<Scale>() as u32,
                adapterId: first.sourceInfo.adapterId,
                id: first.sourceInfo.id,
            },
            values: [0; 3],
        };
        let read = DisplayConfigGetDeviceInfo(&mut now.header);
        let [least, current, most] = now.values;
        println!("read {read}: from {least} to {most}, now {current}");
        let usual = -least;
        let wanted = STEPS.iter().position(|step| *step == percent).unwrap_or(0) as i32 - usual;
        let mut next = Scale {
            header: now.header,
            values: [wanted, 0, 0],
        };
        next.header.r#type = DISPLAYCONFIG_DEVICE_INFO_TYPE(-4);
        next.header.size = size_of::<DISPLAYCONFIG_DEVICE_INFO_HEADER>() as u32 + 4;
        println!(
            "set {percent} %: {}",
            DisplayConfigSetDeviceInfo(&next.header)
        );
        std::thread::sleep(Duration::from_secs(1));
        println!("system now {}", GetDpiForSystem());
    }
}
