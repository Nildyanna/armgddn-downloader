## ADDED Requirements

### Requirement: Controller navigation
The App SHALL let a member reach and use every member-facing page with only a standard controller while its window is in front.

#### Scenario: Start a download
- **WHEN** a member moves to a title with the D-pad and presses A on Download
- **THEN** exactly one download starts, as if the button had been clicked

#### Scenario: Close a dialog
- **WHEN** a dialog is open and the member presses B
- **THEN** the dialog closes and the item selected before it is selected again

#### Scenario: App in the background
- **WHEN** another program is in front
- **THEN** the App does not react to the controller

### Requirement: Controller text entry
The App SHALL show an on-screen keyboard when a text box is opened with the controller.

#### Scenario: Search
- **WHEN** a member presses X and enters a name with the on-screen keyboard
- **THEN** the results appear and can be opened with the controller

### Requirement: Controller in looks
The App SHALL offer a pointer moved by the left stick while a look is shown.

#### Scenario: Open a title in a look
- **WHEN** a look is shown and the member points at a title and presses A
- **THEN** the look opens that title

### Requirement: Controller setting
The App SHALL provide a setting that turns controller support off.

#### Scenario: Turned off
- **WHEN** the setting is off
- **THEN** controller input has no effect in the App
