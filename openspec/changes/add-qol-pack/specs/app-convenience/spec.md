## ADDED Requirements

### Requirement: Stay awake while working
The App SHALL keep the PC from sleeping while something is downloading, checked or unpacked, unless the member turned this off.

#### Scenario: Download running
- **WHEN** a download is running
- **THEN** the PC does not go to sleep, and the screen may turn off

#### Scenario: Only waiting to retry
- **WHEN** every download has been waiting to try again for two hours
- **THEN** the PC may sleep

### Requirement: Own speed limit
The App SHALL accept any speed limit from 0.1 MB/s, with one decimal, in Settings and on the Downloads page.

#### Scenario: Typed number
- **WHEN** the member types 12.5
- **THEN** running downloads together stay under 12.5 MB/s

### Requirement: Text size and full screen
The App SHALL remember the text size and full screen.

#### Scenario: Restart
- **WHEN** the App is opened again
- **THEN** it has the same text size and is full screen if it was

### Requirement: My List with the account
The App SHALL keep My List with the signed-in member's account, and SHALL NOT mix the lists of two members on one PC.

#### Scenario: Second PC
- **WHEN** a member saves a game on one PC
- **THEN** it is in My List on their other PC

#### Scenario: Another member
- **WHEN** someone else signs in on the same PC
- **THEN** they see their own list and the first member's changes are kept for that member

### Requirement: Download message
The App SHALL send a private Telegram message when a download ends only if the member turned it on, and only to that member.

#### Scenario: Automatic retry
- **WHEN** a download fails and will try again by itself
- **THEN** no message is sent

### Requirement: Copy link
The App SHALL offer a web link that opens a game's page in the App and SHALL NOT start a download from it.

#### Scenario: Opened
- **WHEN** someone opens the link
- **THEN** the App shows that game's page and waits for Download

