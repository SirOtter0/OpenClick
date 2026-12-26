//! Throwaway: which calls to a program that hangs can be ended, and how.
#![allow(clippy::print_stdout)]
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{HANDLE, POINT};
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCancelCall, CoCreateInstance,
    CoEnableCallCancellation, CoInitializeEx,
};
use windows::Win32::System::Threading::{GetCurrentThreadId, OpenProcess, PROCESS_SUSPEND_RESUME};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::*;
use windows::core::{Interface, Result, link};

link!("ntdll.dll" "system" fn NtSuspendProcess(process: HANDLE) -> i32);
link!("ntdll.dll" "system" fn NtResumeProcess(process: HANDLE) -> i32);

fn main() {
    let numbers: Vec<i32> = std::env::args()
        .skip(1)
        .map(|a| a.parse().unwrap())
        .collect();
    let (point, process) = (
        POINT {
            x: numbers[0],
            y: numbers[1],
        },
        numbers[2] as u32,
    );
    // SAFETY: throwaway, with its own values.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        println!("enable {:?}", CoEnableCallCancellation(None));
        let automation: IUIAutomation =
            CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).unwrap();
        let settings: IUIAutomation2 = automation.cast().unwrap();
        settings.SetAutoSetFocus(false).unwrap();
        println!(
            "limits before: connection {:?}, transaction {:?}",
            settings.ConnectionTimeout(),
            settings.TransactionTimeout()
        );
        settings.SetTransactionTimeout(3000).unwrap();
        settings.SetConnectionTimeout(3000).unwrap();
        let mut found = None;
        for _ in 0..12 {
            let element = automation.ElementFromPoint(point).unwrap();
            if element.CurrentControlType() == Ok(UIA_ButtonControlTypeId) {
                found = Some(element);
                break;
            }
            thread::sleep(Duration::from_millis(500));
        }
        let element = found.expect("a button");
        println!(
            "framework {:?}, provider {:?}",
            element.CurrentFrameworkId(),
            element.CurrentProviderDescription()
        );
        let invoke: Result<IUIAutomationInvokePattern> =
            element.GetCurrentPatternAs(UIA_InvokePatternId);
        let old: Result<IUIAutomationLegacyIAccessiblePattern> =
            element.GetCurrentPatternAs(UIA_LegacyIAccessiblePatternId);
        let direct = old
            .as_ref()
            .ok()
            .and_then(|old| Some((old.GetIAccessible().ok()?, old.CurrentChildId().ok()?)));
        let handle = OpenProcess(PROCESS_SUSPEND_RESUME, false, process).unwrap();
        let own = GetCurrentThreadId();
        type Call<'a> = (&'a str, Box<dyn Fn() -> Result<()> + 'a>);
        let mut calls: Vec<Call> = vec![(
            "enabled",
            Box::new(|| element.CurrentIsEnabled().map(|_| ())),
        )];
        if let Ok(invoke) = &invoke {
            calls.push(("invoke", Box::new(|| invoke.Invoke())));
        }
        if let Ok(old) = &old {
            calls.push(("default", Box::new(|| old.DoDefaultAction())));
        }
        if let Some((control, child)) = &direct {
            calls.push((
                "state",
                Box::new(|| control.get_accState(&VARIANT::from(*child)).map(|_| ())),
            ));
            calls.push((
                "direct",
                Box::new(|| control.accDoDefaultAction(&VARIANT::from(*child))),
            ));
        }
        for cancel in [true, false] {
            for (name, call) in &calls {
                println!("{name} before: {:?}", call().map_err(|e| e.code()));
                thread::sleep(Duration::from_millis(300));
                let raw = handle.0 as usize;
                NtSuspendProcess(handle);
                let resumer = thread::spawn(move || {
                    thread::sleep(Duration::from_secs(6));
                    NtResumeProcess(HANDLE(raw as *mut _));
                });
                let over = Arc::new(AtomicBool::new(false));
                let said = Arc::new(Mutex::new(Vec::new()));
                let (seen, notes) = (over.clone(), said.clone());
                let watcher = thread::spawn(move || {
                    let start = Instant::now();
                    while !seen.load(Ordering::Relaxed) {
                        if cancel && start.elapsed() > Duration::from_secs(3) {
                            let result = CoCancelCall(own, 0);
                            let mut notes = notes.lock().unwrap();
                            if notes.len() < 4 {
                                notes.push(format!("{:?}", result.map_err(|e| e.code())));
                            }
                        }
                        thread::sleep(Duration::from_millis(100));
                    }
                });
                let start = Instant::now();
                let result = call();
                let took = start.elapsed().as_millis();
                over.store(true, Ordering::Relaxed);
                watcher.join().unwrap();
                println!(
                    "{name} cancel {cancel}: {took} ms, {:?}, {:?}",
                    result.map_err(|e| e.code()),
                    said.lock().unwrap()
                );
                resumer.join().unwrap();
                thread::sleep(Duration::from_millis(1500));
            }
        }
    }
}
