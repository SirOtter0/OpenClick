//! The page that a target belongs to, and the tab that shows it.
use crate::Halt;
use crate::eyes::{Eyes, is_a, there};
use crate::window::Window;
use windows::Win32::UI::Accessibility::{
    IUIAutomation, IUIAutomationElement, IUIAutomationSelectionItemPattern,
    IUIAutomationValuePattern, TreeScope_Descendants, UIA_DocumentControlTypeId,
    UIA_SelectionItemPatternId, UIA_TabItemControlTypeId, UIA_ValuePatternId,
};
use windows::core::Result;

/// More steps than any browser has between a page and its window.
const DEEP: usize = 64;

pub struct Page {
    pub document: IUIAutomationElement,
    /// Up to the `#`. It stays in memory and is never shown.
    address: String,
    /// What holds the page in its tab. It stays when the page is loaded again.
    holder: Option<IUIAutomationElement>,
}

impl Page {
    /// Nothing if it is not a page with an address, as in a text editor.
    pub fn of(eyes: &Eyes, document: IUIAutomationElement) -> Option<Page> {
        let address = address(&document).ok().filter(|text| !text.is_empty())?;
        Some(Page {
            holder: eyes.parent(&document).ok(),
            document,
            address,
        })
    }

    /// Whether the page still shows the same address.
    pub fn still_there(&self) -> std::result::Result<bool, Halt> {
        Ok(there(address(&self.document))?.is_some_and(|now| now == self.address))
    }

    /// Whether its program says that nobody can see it, as behind another tab.
    pub fn out_of_sight(&self) -> bool {
        // SAFETY: a COM call without arguments.
        unsafe { self.document.CurrentIsOffscreen() }.is_ok_and(|answer| answer.as_bool())
    }

    /// The same page after it was loaded again.
    pub fn again(
        &self,
        eyes: &Eyes,
        inner: Option<Window>,
    ) -> std::result::Result<Option<Page>, Halt> {
        let place = match inner {
            Some(window) => there(eyes.top(window))?,
            None => self.holder.clone(),
        };
        let Some(place) = place else {
            return Ok(None);
        };
        Ok(self.same_in(eyes, &place)?.into_iter().next())
    }

    /// The pages in here that show the same address.
    pub fn same_in(
        &self,
        eyes: &Eyes,
        top: &IUIAutomationElement,
    ) -> std::result::Result<Vec<Page>, Halt> {
        let all = there(eyes.documents(top))?.unwrap_or_default();
        let pages = all.into_iter().filter_map(|one| Page::of(eyes, one));
        Ok(pages.filter(|page| page.address == self.address).collect())
    }

    /// Whether this window holds the page now. A tab behind another one is outside.
    pub fn belongs_to(&self, eyes: &Eyes, window: Window) -> std::result::Result<bool, Halt> {
        let mut at = self.document.clone();
        for _ in 0..DEEP {
            let Some(parent) = there(eyes.parent(&at))? else {
                break;
            };
            // SAFETY: a COM call without arguments.
            if there(unsafe { parent.CurrentNativeWindowHandle() })? == Some(window.0) {
                return Ok(true);
            }
            at = parent;
        }
        Ok(false)
    }
}

fn address(document: &IUIAutomationElement) -> Result<String> {
    // SAFETY: COM calls with our own values.
    let value = unsafe {
        document
            .GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId)?
            .CurrentValue()?
    };
    let text = String::from_utf16_lossy(&value);
    Ok(text.split('#').next().unwrap_or_default().to_owned())
}

/// A tab of Firefox. All of them share one window, so a click on a point reaches the one
/// that is in front.
pub struct Tab(IUIAutomationSelectionItemPattern);

impl Tab {
    pub fn in_front_of(
        eyes: &Eyes,
        automation: &IUIAutomation,
        top: &IUIAutomationElement,
    ) -> Option<Tab> {
        let tabs = is_a(automation, UIA_TabItemControlTypeId).ok()?;
        // SAFETY: COM calls with our own values.
        unsafe {
            let all = top.FindAll(TreeScope_Descendants, &tabs).ok()?;
            (0..all.Length().ok()?).find_map(|at| {
                let element = all.GetElement(at).ok()?;
                let tab: IUIAutomationSelectionItemPattern = element
                    .GetCurrentPatternAs(UIA_SelectionItemPatternId)
                    .ok()?;
                let selected = tab.CurrentIsSelected().ok()?.as_bool();
                // Pages can have tabs of their own.
                (selected && !in_a_page(eyes, element)).then_some(Tab(tab))
            })
        }
    }

    pub fn in_front(&self) -> std::result::Result<Option<bool>, Halt> {
        // SAFETY: a COM call without arguments.
        there(unsafe { self.0.CurrentIsSelected() }).map(|answer| answer.map(|yes| yes.as_bool()))
    }
}

fn in_a_page(eyes: &Eyes, mut element: IUIAutomationElement) -> bool {
    for _ in 0..DEEP {
        let Ok(parent) = eyes.parent(&element) else {
            return false;
        };
        // SAFETY: a COM call without arguments.
        if unsafe { parent.CurrentControlType() } == Ok(UIA_DocumentControlTypeId) {
            return true;
        }
        element = parent;
    }
    false
}
