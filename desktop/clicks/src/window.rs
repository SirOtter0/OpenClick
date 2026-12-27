//! What Windows tells about a window, a program and the screen.
use crate::{Halt, Refusal};
use engine::run::Wait;
use std::ffi::c_void;
use std::time::Duration;
use windows::Win32::Foundation::{
    CloseHandle, ERROR_ACCESS_DENIED, ERROR_INVALID_WINDOW_HANDLE, FILETIME, HANDLE, HWND, LPARAM,
    POINT, RECT, WPARAM,
};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
use windows::Win32::Graphics::Gdi::{ClientToScreen, ScreenToClient};
use windows::Win32::Security::{
    GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation, TOKEN_MANDATORY_LABEL,
    TOKEN_QUERY, TokenIntegrityLevel,
};
use windows::Win32::System::StationsAndDesktops::{
    CloseDesktop, DESKTOP_CONTROL_FLAGS, DESKTOP_READOBJECTS, GetUserObjectInformationW,
    OpenInputDesktop, UOI_NAME,
};
use windows::Win32::System::SystemInformation::GetSystemTimeAsFileTime;
use windows::Win32::System::Threading::{
    GetProcessTimes, OpenProcess, OpenProcessToken, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
};
use windows::Win32::UI::HiDpi::{
    DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, GetDpiForWindow, SetThreadDpiAwarenessContext,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CWP_SKIPDISABLED, CWP_SKIPINVISIBLE, ChildWindowFromPointEx, EnumWindows, FindWindowExW,
    GA_ROOT, GA_ROOTOWNER, GWL_EXSTYLE, GetAncestor, GetClassNameW, GetClientRect, GetShellWindow,
    GetWindowLongW, GetWindowThreadProcessId, HWND_TOP, IsIconic, IsWindow, IsWindowVisible,
    SMTO_ABORTIFHUNG, SW_SHOWNOACTIVATE, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE,
    SWP_NOSIZE, SendMessageTimeoutW, SetWindowPos, ShowWindowAsync, WM_NULL, WS_EX_TOPMOST,
    WindowFromPoint,
};
use windows::core::{BOOL, Error, HSTRING, PWSTR, w};

/// Milliseconds until a program counts as not answering.
const PATIENCE: u32 = 3000;

/// Every place in this crate is a real pixel of the screen, with any scaling.
pub fn use_physical_pixels() {
    // SAFETY: it changes only how Windows counts pixels for this thread.
    unsafe { SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Window(pub HWND);

// SAFETY, for this whole block: Windows checks a handle before it uses it, and an old one
// makes the call fail. All the pointers are to values that live longer than the call.
impl Window {
    pub fn under(screen: POINT) -> Option<Window> {
        // SAFETY: see above.
        let window = unsafe { WindowFromPoint(screen) };
        (!window.is_invalid()).then_some(Window(window))
    }

    pub fn root(self) -> Window {
        // SAFETY: see above.
        Window(unsafe { GetAncestor(self.0, GA_ROOT) })
    }

    /// The window that opened it, or itself.
    fn owner(self) -> Window {
        // SAFETY: see above.
        Window(unsafe { GetAncestor(self.0, GA_ROOTOWNER) })
    }

    /// The taskbar, the Start menu, the desktop, and what they open: the hidden icons, their
    /// menus and the notices.
    fn of_the_shell(self, process: u32) -> bool {
        let class = self.class();
        let is = |classes: &[&str]| classes.contains(&class.as_str());
        if is(&[
            "Shell_TrayWnd",
            "Shell_SecondaryTrayWnd",
            "Progman",
            "WorkerW",
        ]) {
            return true;
        }
        // SAFETY: see above.
        let shell = Window(unsafe { GetShellWindow() }).process();
        // The windows of folders belong to the same program.
        let folders = [
            "CabinetWClass",
            "ExploreWClass",
            "OperationStatusWindow",
            "#32770",
        ];
        if process == shell && !is(&folders) {
            return true;
        }
        let menus = [
            "StartMenuExperienceHost.exe",
            "SearchHost.exe",
            "SearchApp.exe",
            "ShellExperienceHost.exe",
            "ShellHost.exe",
        ];
        file_of(process)
            .is_some_and(|name| menus.iter().any(|menu| menu.eq_ignore_ascii_case(&name)))
    }

    pub fn exists(self) -> bool {
        // SAFETY: see above.
        unsafe { IsWindow(Some(self.0)) }.as_bool()
    }

    /// The program did not hide it. Another window can still cover it.
    pub fn visible(self) -> bool {
        // SAFETY: see above.
        unsafe { IsWindowVisible(self.0) }.as_bool()
    }

    pub fn minimized(self) -> bool {
        // SAFETY: see above.
        unsafe { IsIconic(self.0) }.as_bool()
    }

    /// Windows does not draw it, for example because it is on another desktop.
    pub fn cloaked(self) -> bool {
        let mut value = 0u32;
        // SAFETY: see above. The size is that of the value.
        let _ = unsafe {
            DwmGetWindowAttribute(self.0, DWMWA_CLOAKED, (&raw mut value).cast::<c_void>(), 4)
        };
        value != 0
    }

    /// 0 if it is gone.
    pub fn process(self) -> u32 {
        let mut process = 0;
        // SAFETY: see above.
        unsafe { GetWindowThreadProcessId(self.0, Some(&mut process)) };
        process
    }

    pub fn class(self) -> String {
        let mut buffer = [0; 257];
        // SAFETY: see above.
        let length = unsafe { GetClassNameW(self.0, &mut buffer) };
        String::from_utf16_lossy(&buffer[..length.max(0) as usize])
    }

    /// Of its client area.
    pub fn size(self) -> Option<(i32, i32)> {
        let mut area = RECT::default();
        // SAFETY: see above.
        unsafe { GetClientRect(self.0, &mut area) }.ok()?;
        Some((area.right, area.bottom))
    }

    pub fn dpi(self) -> u32 {
        // SAFETY: see above.
        unsafe { GetDpiForWindow(self.0) }.max(1)
    }

    /// Where a place of the screen is in its client area.
    pub fn place_of(self, mut point: POINT) -> POINT {
        // SAFETY: see above.
        let _ = unsafe { ScreenToClient(self.0, &mut point) };
        point
    }

    /// Where a place of its client area is on the screen.
    pub fn on_screen(self, mut point: POINT) -> POINT {
        // SAFETY: see above.
        let _ = unsafe { ClientToScreen(self.0, &mut point) };
        point
    }

    /// The innermost child at this place, whatever covers the window. The page of a browser
    /// calls itself transparent and takes the clicks all the same.
    pub fn deepest(self, screen: POINT) -> Window {
        let mut window = self;
        // More levels than any program has, so that a broken answer cannot hold us.
        for _ in 0..64 {
            // SAFETY: see above.
            let child = unsafe {
                ChildWindowFromPointEx(
                    window.0,
                    window.place_of(screen),
                    CWP_SKIPINVISIBLE | CWP_SKIPDISABLED,
                )
            };
            if child.is_invalid() || child == window.0 {
                break;
            }
            window = Window(child);
        }
        window
    }

    /// The part of this kind that is not hidden, as the page of a browser. A bar at its side can
    /// be a page as well, so it is the widest one.
    pub fn part_in_sight(self, kind: &str) -> Option<Window> {
        let kind = HSTRING::from(kind);
        let mut last = None;
        // More parts than any program has, in case their order changes meanwhile.
        let parts = (0..64).map_while(|_| {
            // SAFETY: see above.
            last = unsafe { FindWindowExW(Some(self.0), last, &kind, None) }.ok();
            last.map(Window)
        });
        parts
            .filter(|part| part.visible())
            .max_by_key(|part| part.size().map(|(width, _)| width))
    }

    /// Whether its program takes messages now, so that no clicks pile up in one that hangs.
    pub(crate) fn answers(self) -> Result<(), Halt> {
        let mut answer = 0;
        // SAFETY: see above. The message does nothing.
        let sent = unsafe {
            SendMessageTimeoutW(
                self.0,
                WM_NULL,
                WPARAM(0),
                LPARAM(0),
                SMTO_ABORTIFHUNG,
                PATIENCE,
                Some(&mut answer),
            )
        };
        if sent.0 != 0 {
            return Ok(());
        }
        Err(halt(&Error::from_thread()))
    }

    /// Puts it behind another window, or in front of all if there is none, and never gives it
    /// the keyboard.
    pub fn uncover(self, front: Option<Window>) {
        let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS;
        // SAFETY: see above.
        unsafe {
            if self.minimized() {
                let _ = ShowWindowAsync(self.0, SW_SHOWNOACTIVATE);
            }
            // Behind a normal window it would lose its place above all of them.
            let style = GetWindowLongW(self.0, GWL_EXSTYLE) as u32;
            if style & WS_EX_TOPMOST.0 == 0 {
                let front = front.map_or(HWND_TOP, |window| window.0);
                let _ = SetWindowPos(self.0, Some(front), 0, 0, 0, 0, flags);
            }
        }
    }

    /// The file of its program, without the folder, which can hold a person's name.
    pub fn program(self) -> Option<String> {
        let name = file_of(self.process())?;
        if !name.eq_ignore_ascii_case("ApplicationFrameHost.exe") {
            return Some(name);
        }
        // Apps from the Store share this frame. The app is in the window inside of it.
        // SAFETY: see above.
        let app =
            unsafe { FindWindowExW(Some(self.0), None, w!("Windows.UI.Core.CoreWindow"), None) };
        app.ok()
            .and_then(|app| file_of(Window(app).process()))
            .or(Some(name))
    }
}

/// Every window that is not inside of another one, the front one first.
pub fn all() -> Vec<Window> {
    extern "system" fn each(window: HWND, list: LPARAM) -> BOOL {
        // SAFETY: the list outlives the call that brings us here, and nobody else has it.
        unsafe { &mut *(list.0 as *mut Vec<Window>) }.push(Window(window));
        BOOL(1)
    }
    let mut list: Vec<Window> = Vec::new();
    // SAFETY: `each` runs only during this call.
    let _ = unsafe { EnumWindows(Some(each), LPARAM((&raw mut list) as isize)) };
    list
}

/// Why a message did not arrive.
pub(crate) fn halt(error: &Error) -> Halt {
    let is = |code: windows::Win32::Foundation::WIN32_ERROR| error.code() == code.to_hresult();
    if is(ERROR_ACCESS_DENIED) {
        Halt::Failed
    } else if is(ERROR_INVALID_WINDOW_HANDLE) {
        Halt::Closed
    } else {
        Halt::Wait(Wait::Silent)
    }
}

/// The window at this place, if it may be chosen, and the part of it that gets the click.
/// `own` is how far Windows trusts us. Quick enough for the hook of the mouse.
pub fn at(screen: POINT, own: Option<u32>) -> Result<(Window, Window), Refusal> {
    let part = Window::under(screen).ok_or(Refusal::Nothing)?;
    let window = part.root();
    let process = window.process();
    let us = std::process::id();
    // A list that opens in the panel can be a window of the program that draws the panel.
    if process == us || window.owner().process() == us {
        return Err(Refusal::Own);
    }
    if window.of_the_shell(process) {
        return Err(Refusal::Shell);
    }
    if beyond(process, own) {
        return Err(Refusal::Administrator);
    }
    Ok((window, part))
}

struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: the handle is ours and nobody else closes it.
        let _ = unsafe { CloseHandle(self.0) };
    }
}

fn open(process: u32) -> Option<Handle> {
    // SAFETY: it asks for the right to read the name, and nothing else.
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process) };
    handle.ok().map(Handle)
}

fn file_of(process: u32) -> Option<String> {
    let handle = open(process)?;
    let mut buffer = vec![0; 32_768];
    let mut length = buffer.len() as u32;
    // SAFETY: the length is that of the buffer.
    unsafe {
        QueryFullProcessImageNameW(
            handle.0,
            PROCESS_NAME_WIN32,
            PWSTR(buffer.as_mut_ptr()),
            &mut length,
        )
    }
    .ok()?;
    let path = String::from_utf16_lossy(&buffer[..length as usize]);
    path.rsplit('\\').next().map(str::to_owned)
}

/// How long a program has been open. Nothing if Windows does not tell.
pub(crate) fn age(process: u32) -> Option<Duration> {
    let handle = open(process)?;
    let [mut start, mut end, mut kernel, mut user] = [FILETIME::default(); 4];
    // SAFETY: the times live longer than the call, and the handle is open.
    unsafe { GetProcessTimes(handle.0, &mut start, &mut end, &mut kernel, &mut user) }.ok()?;
    // SAFETY: it needs nothing.
    let now = unsafe { GetSystemTimeAsFileTime() };
    let ticks =
        |time: FILETIME| (u64::from(time.dwHighDateTime) << 32) | u64::from(time.dwLowDateTime);
    // Each of them is a ten-millionth of a second. Somebody can have changed the clock.
    let ticks = ticks(now).checked_sub(ticks(start))?;
    Some(Duration::from_micros(ticks / 10))
}

/// How far Windows trusts a program: more if it runs as administrator. Nothing if Windows does
/// not tell.
pub fn trust(process: u32) -> Option<u32> {
    let handle = open(process)?;
    let mut token = HANDLE::default();
    // SAFETY: the pointer is to our own value.
    unsafe { OpenProcessToken(handle.0, TOKEN_QUERY, &mut token) }.ok()?;
    let token = Handle(token);
    // The label, and behind it the identifier of up to 68 bytes to which it points.
    let mut label = [0u64; 16];
    let mut length = 0;
    // SAFETY: the size is that of the buffer. Windows has written the whole label with its
    // identifier into it before anything is read, and the label needs no other alignment.
    unsafe {
        GetTokenInformation(
            token.0,
            TokenIntegrityLevel,
            Some(label.as_mut_ptr().cast::<c_void>()),
            size_of_val(&label) as u32,
            &mut length,
        )
        .ok()?;
        let sid = (*label.as_ptr().cast::<TOKEN_MANDATORY_LABEL>()).Label.Sid;
        let last = u32::from(*GetSidSubAuthorityCount(sid)).checked_sub(1)?;
        Some(*GetSidSubAuthority(sid, last))
    }
}

/// Whether Windows keeps our clicks away from a program, because it trusts that one more.
pub fn beyond(process: u32, own: Option<u32>) -> bool {
    // Nothing is less than any number: what cannot be asked is out of reach.
    trust(process).is_none_or(|level| own < Some(level))
}

/// Whether the keyboard belongs to the lock screen, or to a question of Windows.
pub fn locked() -> bool {
    // SAFETY: the desktop is closed again, and the size is that of the buffer.
    unsafe {
        let Ok(desktop) = OpenInputDesktop(DESKTOP_CONTROL_FLAGS(0), false, DESKTOP_READOBJECTS)
        else {
            return true;
        };
        let mut name = [0u16; 64];
        let asked = GetUserObjectInformationW(
            HANDLE(desktop.0),
            UOI_NAME,
            Some(name.as_mut_ptr().cast::<c_void>()),
            size_of_val(&name) as u32,
            None,
        );
        let _ = CloseDesktop(desktop);
        let length = name.iter().position(|c| *c == 0).unwrap_or(0);
        asked.is_err() || String::from_utf16_lossy(&name[..length]) != "Default"
    }
}
