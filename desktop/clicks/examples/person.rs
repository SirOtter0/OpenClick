//! For the checks: what a person does at the computer, and what they see. One JSON order in
//! each line, and one answer. Nothing of this is in the program.
use serde_json::{Value, json};
use std::io::{BufRead, Write, stdin, stdout};
use std::thread::sleep;
use std::time::{Duration, Instant};
use windows::Win32::Devices::Display::{
    DISPLAYCONFIG_DEVICE_INFO_HEADER, DISPLAYCONFIG_DEVICE_INFO_TYPE, DisplayConfigGetDeviceInfo,
    DisplayConfigSetDeviceInfo, GetDisplayConfigBufferSizes, QDC_ONLY_ACTIVE_PATHS,
    QueryDisplayConfig,
};
use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
use windows::Win32::Security::AppLocker::{
    SAFER_COMPUTE_TOKEN_FROM_LEVEL_FLAGS, SAFER_LEVEL_OPEN, SAFER_LEVELID_NORMALUSER,
    SAFER_SCOPEID_USER, SaferCloseLevel, SaferComputeTokenFromLevel, SaferCreateLevel,
};
use windows::Win32::Security::{
    CreateWellKnownSid, PSID, SAFER_LEVEL_HANDLE, SID_AND_ATTRIBUTES, SetTokenInformation,
    TOKEN_MANDATORY_LABEL, TokenIntegrityLevel, WinMediumLabelSid,
};
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
};
use windows::Win32::System::SystemServices::SE_GROUP_INTEGRITY;
use windows::Win32::System::Threading::{
    CREATE_NO_WINDOW, CreateProcessAsUserW, OpenProcess, PROCESS_INFORMATION,
    PROCESS_SUSPEND_RESUME, STARTUPINFOW,
};
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation, IUIAutomationElement, TreeScope_Subtree,
    UIA_AutomationIdPropertyId, UIA_BoundingRectanglePropertyId, UIA_ControlTypePropertyId,
    UIA_HasKeyboardFocusPropertyId, UIA_IsEnabledPropertyId, UIA_NamePropertyId,
    UIA_TextControlTypeId,
};
use windows::Win32::UI::HiDpi::{
    DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, GetDpiForWindow, SetProcessDpiAwarenessContext,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, MOD_CONTROL, MOD_SHIFT, MOUSEEVENTF_LEFTDOWN,
    MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, RegisterHotKey,
    SwapMouseButton, UnregisterHotKey, VK_F8, keybd_event, mouse_event,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GA_ROOT, GetAncestor, GetClassNameW, GetCursorPos, GetForegroundWindow,
    GetWindowRect, GetWindowThreadProcessId, HWND_BROADCAST, HWND_TOP, InternalGetWindowText,
    IsIconic, IsWindowVisible, PostMessageW, SC_MONITORPOWER, SW_SHOWMINNOACTIVE,
    SW_SHOWNOACTIVATE, SWP_NOACTIVATE, SWP_SHOWWINDOW, SendNotifyMessageW, SetCursorPos,
    SetWindowPos, ShowWindowAsync, WM_CLOSE, WM_SYSCOMMAND, WindowFromPoint,
};
use windows::core::{BOOL, PCWSTR, PWSTR, link};

link!("ntdll.dll" "system" fn NtSuspendProcess(process: HANDLE) -> i32);
link!("ntdll.dll" "system" fn NtResumeProcess(process: HANDLE) -> i32);
link!("user32.dll" "system" fn LockWorkStation() -> BOOL);

fn pause(ms: u64) {
    sleep(Duration::from_millis(ms));
}

fn main() {
    // SAFETY: in this whole file, calls with our own values and handles that Windows checks.
    let _ = unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
    // SAFETY: see above.
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    // SAFETY: see above.
    let eyes = unsafe { CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER) };
    let eyes: IUIAutomation = eyes.unwrap();
    let mut out = stdout().lock();
    for line in stdin().lock().lines() {
        let order: Value = serde_json::from_str(&line.unwrap()).unwrap();
        let number = |name: &str| order[name].as_i64().unwrap_or_default() as i32;
        let window = HWND(order["window"].as_i64().unwrap_or_default() as *mut _);
        let answer = match order["do"].as_str().unwrap_or_default() {
            "windows" => windows(),
            "place" => {
                // SAFETY: see above.
                let placed = unsafe {
                    let _ = ShowWindowAsync(window, SW_SHOWNOACTIVATE);
                    pause(100);
                    SetWindowPos(
                        window,
                        Some(HWND_TOP),
                        number("x"),
                        number("y"),
                        number("w"),
                        number("h"),
                        SWP_NOACTIVATE | SWP_SHOWWINDOW,
                    )
                };
                pause(100);
                json!(placed.is_ok())
            }
            "minimize" => {
                // SAFETY: see above.
                json!(unsafe { ShowWindowAsync(window, SW_SHOWMINNOACTIVE) }.as_bool())
            }
            "close" => {
                // SAFETY: see above.
                let sent = unsafe { PostMessageW(Some(window), WM_CLOSE, WPARAM(0), LPARAM(0)) };
                json!(sent.is_ok())
            }
            "state" => state(window),
            // SAFETY: see above.
            "front" => json!(unsafe { GetAncestor(GetForegroundWindow(), GA_ROOT) }.0 as i64),
            // Also a notice of Windows, which is in no list of windows.
            "under" => {
                let there = POINT {
                    x: number("x"),
                    y: number("y"),
                };
                // SAFETY: see above.
                json!(unsafe { GetAncestor(WindowFromPoint(there), GA_ROOT) }.0 as i64)
            }
            "pointer" => json!(pointer()),
            "move" => {
                // SAFETY: see above.
                json!(unsafe { SetCursorPos(number("x"), number("y")) }.is_ok())
            }
            "click" => {
                let right = order["right"].as_bool().unwrap_or_default();
                click(number("x"), number("y"), right, number("times").max(1));
                json!(true)
            }
            // Presses the right button where the pointer is, or lets it go.
            "drag" => {
                let how = if order["on"].as_bool().unwrap_or_default() {
                    MOUSEEVENTF_RIGHTDOWN
                } else {
                    MOUSEEVENTF_RIGHTUP
                };
                // SAFETY: see above.
                unsafe { mouse_event(how, 0, 0, 0, 0) };
                json!(true)
            }
            // For the left hand, as in the settings of Windows.
            "swap" => {
                // SAFETY: see above.
                let _ = unsafe { SwapMouseButton(order["on"].as_bool().unwrap_or_default()) };
                json!(true)
            }
            "look" => look(&eyes, window).unwrap_or_else(|error| {
                // The window has just gone.
                json!([{ "error": error.to_string() }])
            }),
            "keys" => {
                keys(&order["keys"]);
                json!(true)
            }
            // Holds one key, as a finger that stays on it.
            "hold" => {
                for _ in 0..number("times") {
                    key(number("key") as u8, true);
                    pause(30);
                }
                json!(true)
            }
            "release" => {
                key(number("key") as u8, false);
                json!(true)
            }
            "work" => json!(work(
                number("x"),
                number("y"),
                order["text"].as_str().unwrap_or_default(),
                number("ms") as u64,
            )),
            // Another program takes Ctrl + Shift and this key for itself, or lets them go.
            "grab" => {
                let code = order["key"].as_u64().unwrap_or(VK_F8.0.into()) as u32;
                // SAFETY: see above.
                let taken = unsafe { RegisterHotKey(None, 1, MOD_CONTROL | MOD_SHIFT, code) };
                json!(taken.is_ok())
            }
            // SAFETY: see above.
            "free" => json!(unsafe { UnregisterHotKey(None, 1) }.is_ok()),
            // SAFETY: see above.
            "lock" => json!(unsafe { LockWorkStation() }.as_bool()),
            "screen" => {
                screen(order["on"].as_bool().unwrap_or(true));
                json!(true)
            }
            "scale" => json!(scale(number("percent"))),
            "suspend" => json!(suspend(number("process") as u32, number("ms") as u64)),
            "lower" => match lower(order["line"].as_str().unwrap_or_default()) {
                Ok(process) => json!(process),
                Err(error) => json!({ "error": error.to_string() }),
            },
            other => json!({ "error": format!("unknown order {other}") }),
        };
        writeln!(out, "{answer}").unwrap();
        out.flush().unwrap();
    }
}

fn windows() -> Value {
    extern "system" fn each(window: HWND, list: LPARAM) -> BOOL {
        // SAFETY: the list outlives the call that brings us here.
        let list = unsafe { &mut *(list.0 as *mut Vec<Value>) };
        let (mut title, mut class) = ([0; 256], [0; 256]);
        let mut area = RECT::default();
        let mut process = 0;
        // SAFETY: see `main`.
        unsafe {
            if !IsWindowVisible(window).as_bool() {
                return BOOL(1);
            }
            let title = {
                let length = InternalGetWindowText(window, &mut title);
                String::from_utf16_lossy(&title[..length.max(0) as usize])
            };
            let class = {
                let length = GetClassNameW(window, &mut class);
                String::from_utf16_lossy(&class[..length.max(0) as usize])
            };
            let _ = GetWindowRect(window, &mut area);
            GetWindowThreadProcessId(window, Some(&mut process));
            list.push(json!({
                "window": window.0 as i64,
                "title": title,
                "class": class,
                "process": process,
                "area": [area.left, area.top, area.right, area.bottom],
                "minimized": IsIconic(window).as_bool(),
            }));
        }
        BOOL(1)
    }
    let mut list: Vec<Value> = Vec::new();
    // SAFETY: see above. The list lives until the call is over.
    let _ = unsafe { EnumWindows(Some(each), LPARAM((&raw mut list) as isize)) };
    json!(list)
}

fn state(window: HWND) -> Value {
    let mut cloaked = 0u32;
    // SAFETY: see `main`.
    unsafe {
        let _ = DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&raw mut cloaked).cast(), 4);
        json!({
            "minimized": IsIconic(window).as_bool(),
            "cloaked": cloaked != 0,
            "dpi": GetDpiForWindow(window),
            "front": GetAncestor(GetForegroundWindow(), GA_ROOT) == window,
        })
    }
}

fn pointer() -> [i32; 2] {
    let mut point = POINT::default();
    // SAFETY: see `main`.
    let _ = unsafe { GetCursorPos(&mut point) };
    [point.x, point.y]
}

/// More than once as fast as a double click.
fn click(x: i32, y: i32, right: bool, times: i32) {
    let (down, up) = if right {
        (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP)
    } else {
        (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP)
    };
    // SAFETY: see `main`.
    unsafe {
        let _ = SetCursorPos(x, y);
        pause(60);
        for time in 0..times {
            if time > 0 {
                pause(110);
            }
            mouse_event(down, 0, 0, 0, 0);
            pause(40);
            mouse_event(up, 0, 0, 0, 0);
        }
    }
    pause(150);
}

/// What a screen reader finds in a window: each thing with its name, the words in it and its
/// place, from the first to the last one.
fn look(eyes: &IUIAutomation, window: HWND) -> windows::core::Result<Value> {
    let mut list = Vec::new();
    // SAFETY: see `main`.
    unsafe {
        let all = eyes.CreateCacheRequest()?;
        all.SetTreeScope(TreeScope_Subtree)?;
        all.SetTreeFilter(&eyes.RawViewCondition()?)?;
        for property in [
            UIA_AutomationIdPropertyId,
            UIA_NamePropertyId,
            UIA_ControlTypePropertyId,
            UIA_IsEnabledPropertyId,
            UIA_HasKeyboardFocusPropertyId,
            UIA_BoundingRectanglePropertyId,
        ] {
            all.AddProperty(property)?;
        }
        visit(&eyes.ElementFromHandleBuildCache(window, &all)?, &mut list)?;
    }
    Ok(json!(list))
}

/// Gives back the words that can be read in it.
fn visit(one: &IUIAutomationElement, list: &mut Vec<Value>) -> windows::core::Result<String> {
    let at = list.len();
    list.push(Value::Null);
    // SAFETY: see `main`.
    unsafe {
        let name = String::from_utf16_lossy(&one.CachedName()?);
        let kind = one.CachedControlType()?;
        let mut words = String::new();
        // An alert of a page is a text without a name and with others inside.
        if kind == UIA_TextControlTypeId && !name.is_empty() {
            words.clone_from(&name);
        } else if let Ok(inside) = one.GetCachedChildren() {
            for next in 0..inside.Length()? {
                words += &visit(&inside.GetElement(next)?, list)?;
            }
        }
        let area = one.CachedBoundingRectangle()?;
        list[at] = json!({
            "id": String::from_utf16_lossy(&one.CachedAutomationId()?),
            "name": name,
            "words": words,
            "kind": kind.0,
            "enabled": one.CachedIsEnabled()?.as_bool(),
            "focused": one.CachedHasKeyboardFocus()?.as_bool(),
            "area": [area.left, area.top, area.right, area.bottom],
        });
        Ok(words)
    }
}

fn key(code: u8, down: bool) {
    let how = if down {
        KEYBD_EVENT_FLAGS(0)
    } else {
        KEYEVENTF_KEYUP
    };
    // SAFETY: see `main`.
    unsafe { keybd_event(code, 0, how, 0) };
}

/// Holds all of them and lets them go in the other order.
fn keys(list: &Value) {
    let list: Vec<u8> = list
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|code| code.as_u64().map(|code| code as u8))
        .collect();
    for code in &list {
        key(*code, true);
        pause(30);
    }
    for code in list.iter().rev() {
        key(*code, false);
        pause(30);
    }
}

/// Writes and moves the pointer around this place for a while. Says how often somebody else
/// had moved the pointer.
fn work(x: i32, y: i32, text: &str, ms: u64) -> u32 {
    let from = Instant::now();
    let gap = ms / (text.len() as u64).max(1);
    let mut strays = 0;
    for (step, letter) in text.bytes().enumerate() {
        key(letter.to_ascii_uppercase(), true);
        pause(10);
        key(letter.to_ascii_uppercase(), false);
        let step = step as i32;
        let place = [x + step * 17 % 160, y + step * 11 % 90];
        // SAFETY: see `main`.
        let _ = unsafe { SetCursorPos(place[0], place[1]) };
        let due = Duration::from_millis(gap * (step as u64 + 1));
        sleep(due.saturating_sub(from.elapsed()));
        strays += u32::from(pointer() != place);
    }
    strays
}

fn screen(on: bool) {
    let state = LPARAM(if on { -1 } else { 2 });
    // SAFETY: see `main`.
    unsafe {
        let order = WPARAM(SC_MONITORPOWER as usize);
        let _ = SendNotifyMessageW(HWND_BROADCAST, WM_SYSCOMMAND, order, state);
        if on {
            // The mouse wakes it for certain.
            let [x, y] = pointer();
            let _ = SetCursorPos(x + 1, y);
            mouse_event(Default::default(), 0, 0, 0, 0);
            let _ = SetCursorPos(x, y);
        }
    }
}

#[repr(C)]
struct Scale {
    header: DISPLAYCONFIG_DEVICE_INFO_HEADER,
    values: [i32; 3],
}

/// Changes the scaling of the first screen as the settings of Windows do. Microsoft does not
/// document it.
fn scale(percent: i32) -> Value {
    const STEPS: [i32; 12] = [100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];
    // SAFETY: see `main`. The sizes are those of the values.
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
        let Some(first) = path.first() else {
            return json!({ "error": "no screen" });
        };
        let mut scale = Scale {
            header: DISPLAYCONFIG_DEVICE_INFO_HEADER {
                r#type: DISPLAYCONFIG_DEVICE_INFO_TYPE(-3),
                size: size_of::<Scale>() as u32,
                adapterId: first.sourceInfo.adapterId,
                id: first.sourceInfo.id,
            },
            values: [0; 3],
        };
        DisplayConfigGetDeviceInfo(&mut scale.header);
        let [least, _, most] = scale.values;
        let wanted = STEPS.iter().position(|step| *step == percent).unwrap_or(0) as i32 + least;
        if wanted > most {
            return json!({ "error": format!("at most {most} steps up") });
        }
        scale.values = [wanted, 0, 0];
        scale.header.r#type = DISPLAYCONFIG_DEVICE_INFO_TYPE(-4);
        scale.header.size = size_of::<DISPLAYCONFIG_DEVICE_INFO_HEADER>() as u32 + 4;
        json!(DisplayConfigSetDeviceInfo(&scale.header) == 0)
    }
}

/// Stops a whole program for a while, as if it hung or the computer slept.
fn suspend(process: u32, ms: u64) -> bool {
    // SAFETY: see `main`.
    unsafe {
        let Ok(handle) = OpenProcess(PROCESS_SUSPEND_RESUME, false, process) else {
            return false;
        };
        let stopped = NtSuspendProcess(handle) == 0;
        pause(ms);
        let resumed = NtResumeProcess(handle) == 0;
        let _ = CloseHandle(handle);
        stopped && resumed
    }
}

/// Starts a program as Windows starts those of somebody who has not asked for the rights of an
/// administrator: without them, and trusted less than the programs that have them.
fn lower(line: &str) -> windows::core::Result<u32> {
    let mut line: Vec<u16> = line.encode_utf16().chain([0]).collect();
    let mut level = SAFER_LEVEL_HANDLE::default();
    let (scope, normal) = (SAFER_SCOPEID_USER, SAFER_LEVELID_NORMALUSER);
    let flags = SAFER_COMPUTE_TOKEN_FROM_LEVEL_FLAGS(0);
    let mut token = HANDLE::default();
    // This takes the rights away, and leaves the program as trusted as we are.
    // SAFETY: see `main`.
    unsafe {
        SaferCreateLevel(scope, normal, SAFER_LEVEL_OPEN, &mut level, None)?;
        let made = SaferComputeTokenFromLevel(level, None, &mut token, flags, None);
        let _ = SaferCloseLevel(level);
        made?;
    }
    // The longest of these identifiers has 68 bytes.
    let mut identifier = [0u32; 17];
    let mut length = size_of_val(&identifier) as u32;
    let label = PSID(identifier.as_mut_ptr().cast());
    let medium = TOKEN_MANDATORY_LABEL {
        Label: SID_AND_ATTRIBUTES {
            Sid: label,
            Attributes: SE_GROUP_INTEGRITY as u32,
        },
    };
    let how = STARTUPINFOW {
        cb: size_of::<STARTUPINFOW>() as u32,
        ..Default::default()
    };
    let mut started = PROCESS_INFORMATION::default();
    // SAFETY: see `main`. The identifier outlives the label that points to it.
    unsafe {
        CreateWellKnownSid(WinMediumLabelSid, None, Some(label), &mut length)?;
        let size = size_of_val(&medium) as u32;
        SetTokenInformation(token, TokenIntegrityLevel, (&raw const medium).cast(), size)?;
        CreateProcessAsUserW(
            Some(token),
            PCWSTR::null(),
            Some(PWSTR(line.as_mut_ptr())),
            None,
            None,
            false,
            CREATE_NO_WINDOW,
            None,
            PCWSTR::null(),
            &how,
            &mut started,
        )?;
        for handle in [started.hThread, started.hProcess, token] {
            let _ = CloseHandle(handle);
        }
    }
    Ok(started.dwProcessId)
}
