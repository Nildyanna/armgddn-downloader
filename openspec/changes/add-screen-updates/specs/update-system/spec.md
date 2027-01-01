## ADDED Requirements

### Requirement: Screen updates without a release
The App SHALL use a signed package of changed screen files from the site when it was made for the running App version and the member is at the level it is open to.

#### Scenario: New package
- **WHEN** a valid, newer package for this App version is available
- **THEN** the App fetches it in the background and shows it from the next start, without interrupting downloads

#### Scenario: App updated
- **WHEN** the App is updated to another version
- **THEN** it shows its own built-in screens until a package for that version exists

### Requirement: Refused packages
The App SHALL refuse a package that is not signed with the screens key, is older than one already used, is for another App version, or contains anything other than permitted screen files.

#### Scenario: Forged or changed package
- **WHEN** the signature or a file's hash does not match
- **THEN** the package is not used and the current screens stay

### Requirement: Return to the built-in screens
The App SHALL return to its built-in screens when a package does not start properly or has been switched off.

#### Scenario: Broken package
- **WHEN** the screens do not report ready within 15 seconds of starting
- **THEN** the built-in screens load and that package is not tried again on this PC

#### Scenario: Switched off
- **WHEN** the site no longer offers the package
- **THEN** the App uses its built-in screens from the next start
