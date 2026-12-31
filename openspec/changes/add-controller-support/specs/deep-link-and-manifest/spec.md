## ADDED Requirements

### Requirement: Game page link
The App SHALL open a game's page for `armgddn://game?name=<title>` and SHALL NOT start a download from it.

#### Scenario: Known title
- **WHEN** another program opens the link with the name of one title in the library
- **THEN** that title's page opens and nothing is downloaded until the member presses Download

#### Scenario: Unknown title
- **WHEN** no single title has that name
- **THEN** a search for the name opens
