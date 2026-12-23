# releases Specification

## Purpose

Defines how published versions of the game are numbered, tagged and described, so that players and developers can tell them apart.

## Requirements

### Requirement: Version numbers
Every version of the game SHALL have a number in three parts that goes up when something players can notice is published. The number SHALL be kept in one place.

#### Scenario: A fix
- **WHEN** a version only fixes problems
- **THEN** the last part goes up

#### Scenario: Something new
- **WHEN** a version adds or changes something players notice
- **THEN** the middle part goes up and the last part starts at zero

### Requirement: Tags and releases
Each new version that is published SHALL have a tag and a release on GitHub for the commit it was built from.

#### Scenario: A new version goes live
- **WHEN** a version without a release has been published to the site
- **THEN** the commit is tagged with the version, and a release describes what is new for players

#### Scenario: Publishing without a new version
- **WHEN** something is published and its version already has a release
- **THEN** tags and releases stay as they are

#### Scenario: A failed deployment
- **WHEN** the tests, the build or the deployment fails
- **THEN** no tag and no release is created

### Requirement: Change history
The project SHALL have a history of changes for each version, written for players.

#### Scenario: Forgotten entry
- **WHEN** the version has no entry in the history
- **THEN** the tests fail, and nothing is published
