# Known issues and verification gaps

- GitHub initially denied repository creation. Access to the private repository was subsequently confirmed. Check the CI record separately.
- Browser, OS, CI and signing status must be established separately. Store listing and signing are outside this task.
- Firefox may immediately destroy an extension context on removal. An inert, invisible overlay node can then remain until the page next navigates. Its content expires after approximately 2.8 seconds. Playback does not survive the removal.
