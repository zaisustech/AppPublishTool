## Purpose

Confirms rendered screenshots are actually store-submittable before they reach a publishing workflow, catching problems deterministically rather than relying on visual spot-checks.

## ADDED Requirements

### Requirement: Validation checks the required properties of rendered output
The system SHALL provide a `screenshots validate` command that checks, for the rendered screenshot set: file existence, PNG format, required dimensions, expected image count, absence of rendering errors, absence of text overflow, and conformance to the target platform/device's screenshot requirements.

#### Scenario: Validating a complete, correct rendered set
- **WHEN** `screenshots validate` is run against a rendered set that matches the manifest's expected count, correct PNG dimensions for the target device, and no overflow
- **THEN** validation reports success for every checked property

#### Scenario: Wrong dimensions for target device
- **WHEN** a rendered PNG's dimensions do not match the required dimensions for its target platform/device
- **THEN** validation reports a specific dimension-mismatch failure identifying the offending file

#### Scenario: Text overflow in rendered copy
- **WHEN** injected headline/subheadline copy overflows its template's designated text region in the rendered output
- **THEN** validation reports a text-overflow failure for that screenshot rather than passing it silently

### Requirement: Validation failures block downstream use, not just warn
The system SHALL treat a validation failure as blocking for any downstream workflow (e.g. store submission) that would consume the rendered screenshots, consistent with the PRD's failure-handling rule that an invalid screenshot must be re-rendered or blocked, never silently accepted.

#### Scenario: Missing expected screenshot count
- **WHEN** the rendered output set has fewer PNGs than the manifest specified
- **THEN** validation reports the shortfall as a blocking failure, and no downstream command may treat the set as complete
