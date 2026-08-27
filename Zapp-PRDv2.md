# Zapp --- Product Requirements Document (PRD)

**Version:** 1.0\
**Status:** Implementation-ready draft\
**Date:** 27 August 2026\
**Target:** Expo / React Native applications for iOS App Store and
Google Play\
**Build policy:** EAS Build only\
**Binary submission policy:** EAS Submit only

------------------------------------------------------------------------

## 1. Executive Summary

Zapp is a local-first TypeScript CLI plus AI-agent skill suite
that automates the publishing lifecycle of an existing Expo/React Native
application.

It combines existing specialist tools rather than rebuilding them:

-   **ASC** for App Store Connect operations;
-   **GPC** or an equivalent supported Google Play automation adapter;
-   **EAS Build** for production builds;
-   **EAS Submit** for binary submission;
-   a custom deterministic HTML/CSS + Playwright screenshot renderer.

The product fills the orchestration gap between an AI coding agent and
specialist publishing tools.

### Core principle

> **Skills guide AI reasoning. Zapp verifies facts and controls
> workflow state. Specialist CLIs execute platform actions.**

The system is designed to minimize human intervention while preventing
an LLM from guessing application identity, privacy facts, store
resources, or workflow state.

------------------------------------------------------------------------

# 2. Problem

Publishing a completed mobile app remains fragmented. A developer must
coordinate:

-   Expo project configuration;
-   iOS bundle identifiers;
-   Android package names;
-   store app records;
-   capabilities;
-   metadata;
-   screenshots;
-   privacy declarations;
-   age/content ratings;
-   review information;
-   build creation;
-   store upload and submission.

An LLM can help, but LLM-only automation is unreliable. It may:

-   derive a bundle ID from an app name;
-   create a duplicate store resource;
-   trust a README over source code;
-   skip validation;
-   guess privacy answers;
-   submit before all requirements are complete.

Existing tools already solve individual platform tasks. The missing
product is a controlled orchestration layer.

------------------------------------------------------------------------

# 3. Product Goals

## G1 --- Existing repository to publishing readiness

Given an existing Expo project, Zapp discovers actual project
facts and prepares a verified publishing workflow.

## G2 --- First-class iOS and Android support

Both platforms are core workflow branches:

-   iOS → App Store Connect;
-   Android → Google Play.

## G3 --- No guessed identifiers

Before any identity-dependent store action, Zapp MUST resolve
the actual:

-   `ios.bundleIdentifier`;
-   `android.package`.

It MUST NOT derive identifiers from the app name.

## G4 --- Create only if missing

Every create-capable workflow follows:

``` text
Resolve configured identity
        ↓
Validate identity
        ↓
Query remote store
        ↓
Exists? ── yes → reuse
   │
   no
   ↓
Create exact configured resource
```

## G5 --- Minimal human intervention

Human input is requested only for required facts that cannot be verified
or safely inferred.

## G6 --- EAS-only build path

Production binaries MUST use EAS Build.

The product MUST NOT create a custom production IPA/AAB pipeline.

## G7 --- EAS-only binary submission path

Store binary upload/submission MUST use EAS Submit.

## G8 --- Deterministic screenshots

Store screenshot rendering MUST use:

-   real app screenshots;
-   structured manifests;
-   reusable HTML/CSS templates;
-   device bezels;
-   Playwright/Chromium rendering;
-   PNG validation.

------------------------------------------------------------------------

# 4. Non-Goals

Version 1 will NOT:

-   replace App Store Connect;
-   replace Google Play Console;
-   replace EAS;
-   build a SaaS backend/dashboard;
-   guarantee store approval;
-   fabricate legal or privacy answers;
-   create a custom visual screenshot editor;
-   generate a new mobile app;
-   bypass authentication;
-   automatically accept legal agreements without explicit
    authorization;
-   support all mobile frameworks.

------------------------------------------------------------------------

# 5. Architecture

``` text
                     AI CODING AGENT
                Claude / Codex / OpenCode
                           │
                           ▼
                    ZAPP SKILLS
                   reasoning + guidance
                           │
                    structured decisions
                           ▼
                    ZAPP CLI
           facts + validation + state workflow
                           │
             ┌─────────────┼─────────────┐
             ▼             ▼             ▼
            ASC           GPC           EAS
       App Store       Google Play   Build/Submit
             │             │             │
             └─────────────┼─────────────┘
                           ▼
                     STORE REVIEW
```

## Responsibility matrix

  Component           Responsibility
  ------------------- --------------------------------------------------
  Skills              How AI should reason
  LLM                 Analysis, classification, copy, plans
  Zapp CLI   Facts, validation, workflow state, orchestration
  ASC                 iOS/App Store Connect operations
  GPC adapter         Android/Google Play operations
  EAS                 Production builds and binary submission
  Screenshot engine   Deterministic screenshot rendering

Zapp MUST NOT duplicate ASC, GPC, or EAS functionality where
the specialist tool already provides it.

------------------------------------------------------------------------

# 6. Source of Truth Rules

Default precedence:

1.  resolved Expo configuration;
2.  actual application source code;
3.  package/dependency manifests;
4.  native configuration;
5.  EAS configuration;
6.  Git history;
7.  PRD;
8.  README;
9.  other documentation;
10. user assumptions.

Documentation MUST NOT override contradictory source evidence without
confirmation.

## Expo identity resolution

The system SHOULD resolve the effective Expo configuration using:

``` bash
npx expo config --type public --json
```

The resolved output is preferred over directly reading only `app.json`,
because the project may use `app.config.js` or `app.config.ts`.

Example required output:

``` json
{
  "ios": {
    "bundleIdentifier": "com.example.app"
  },
  "android": {
    "package": "com.example.app"
  }
}
```

If an enabled platform lacks its required identifier, publishing MUST
block.

------------------------------------------------------------------------

# 7. Canonical App Facts

Discovery creates:

``` text
.publisher/app-facts.json
```

Example:

``` json
{
  "schemaVersion": 1,
  "project": {
    "type": "expo",
    "name": "Example App"
  },
  "platforms": {
    "ios": {
      "enabled": true,
      "bundleIdentifier": {
        "value": "com.example.app",
        "status": "VERIFIED",
        "evidence": ["resolved-expo-config"]
      }
    },
    "android": {
      "enabled": true,
      "packageName": {
        "value": "com.example.app",
        "status": "VERIFIED",
        "evidence": ["resolved-expo-config"]
      }
    }
  },
  "capabilities": {},
  "privacy": {},
  "analysis": {
    "understandingScore": 0
  }
}
```

Fact states:

-   `VERIFIED`
-   `INFERRED`
-   `UNKNOWN`
-   `CONFLICTED`
-   `NEEDS_USER_INPUT`

Unknown MUST be preferred to guessing.

------------------------------------------------------------------------

# 8. Functional Requirements

## FR-1: Project Discovery

``` bash
zapp discover
```

MUST inspect:

-   `package.json`;
-   `app.json`;
-   `app.config.*`;
-   resolved Expo config;
-   `eas.json`;
-   iOS and Android native folders when present;
-   source code;
-   lock files;
-   PRD/README when present;
-   Git history.

Output:

-   canonical app facts;
-   evidence records;
-   detected platforms;
-   detected capabilities;
-   conflicts;
-   blockers.

## FR-2: Capability Detection

The deterministic scanner SHOULD detect evidence for:

-   push notifications;
-   in-app purchases;
-   RevenueCat;
-   React Native IAP;
-   Apple authentication;
-   Google authentication;
-   location;
-   camera;
-   microphone;
-   image picker;
-   media library;
-   analytics;
-   crash reporting;
-   advertising;
-   account/login;
-   backend/network usage.

It MUST distinguish:

1.  dependency installed;
2.  dependency imported;
3.  dependency configured;
4.  capability actually used.

## FR-3: Store Resource Discovery

Before mutation, the CLI MUST model each resource as:

``` text
CHECK → REUSE | CREATE | UPDATE | BLOCK
```

Every mutating operation SHOULD expose:

-   current state;
-   desired state;
-   proposed action;
-   source of identity.

## FR-4: iOS Workflow

The iOS workflow MUST support, where relevant:

-   bundle ID lookup/creation;
-   capability management;
-   App Store Connect app record;
-   version setup;
-   metadata;
-   categories;
-   content rights;
-   age rating;
-   privacy declarations;
-   review information;
-   screenshots;
-   EAS build;
-   EAS submit;
-   status tracking.

ASC operations SHOULD be delegated to ASC rather than reimplemented.

## FR-5: Android Workflow

The Android workflow MUST support, where relevant:

-   package identity;
-   Play application setup;
-   store listing;
-   category/type;
-   content rating;
-   Data Safety;
-   ads declaration;
-   app access;
-   privacy policy;
-   screenshots;
-   release track;
-   EAS build;
-   EAS submit;
-   status tracking.

The exact command capabilities MUST be validated against the chosen GPC
tool before implementation claims full coverage.

## FR-6: Store Metadata

Canonical metadata structure:

``` text
store/
├── shared/
│   └── app-facts.json
├── ios/
│   └── metadata/
└── android/
    └── metadata/
```

The agent MAY generate initial content but MUST:

-   preserve explicit human edits;
-   validate limits;
-   avoid unsupported claims;
-   use verified features only.

## FR-7: Privacy

Privacy workflow:

``` text
Source code
+ Dependencies
+ Permissions
+ Network integrations
+ Configuration
        ↓
Evidence
        ↓
Canonical privacy facts
        ↓
LLM review
        ↓
Apple mapping + Google mapping
```

The system MUST NOT claim "no data collected" based only on an LLM
conclusion.

## FR-8: Screenshot Capture

Support:

-   iOS Simulator;
-   Android Emulator;
-   automated test/navigation scripts;
-   provided raw screenshots.

Automated navigation may be phased in. Rendering must not depend on an
interactive screenshot editor.

## FR-9: Screenshot Planning

The AI produces:

``` json
{
  "template": "kids-fun",
  "screens": [
    {
      "source": "raw/home.png",
      "feature": "interactive_learning",
      "headline": "Learn Through Play",
      "subheadline": "Fun challenges for young learners"
    }
  ]
}
```

Rules:

-   use real app screens;
-   never invent app UI;
-   never claim unsupported features;
-   use verified facts;
-   keep copy store-compliant.

## FR-10: Screenshot Rendering

Pipeline:

``` text
Manifest
   ↓
HTML/CSS template
   ↓
Insert screenshot
   ↓
Insert copy
   ↓
Apply bezel
   ↓
Playwright/Chromium
   ↓
PNG
   ↓
Validation
```

Initial template packs:

-   clean-minimal;
-   bold-hero;
-   premium;
-   kids-fun;
-   feature-focus.

## FR-11: Screenshot Validation

Validate:

-   file existence;
-   PNG format;
-   required dimensions;
-   image count;
-   rendering errors;
-   text overflow;
-   target platform/device requirements.

## FR-12: Workflow Engine

Version 1 may use a custom YAML state engine rather than XState.

Each state MUST support:

-   required inputs;
-   allowed actions;
-   validation;
-   success transition;
-   blocked transition;
-   failure transition;
-   resume.

Example:

``` yaml
id: CHECK_IOS_IDENTITY
requires:
  - facts.platforms.ios.bundleIdentifier
action: ios.checkBundle
on:
  exists: CHECK_IOS_APP
  missing: CREATE_IOS_BUNDLE
  error: BLOCKED
```

## FR-13: Human Input

Ask only for the missing fact.

Example:

``` text
Verified from Expo config:
iOS bundle ID = com.example.app

Missing required value:
App Store primary category
```

Do not ask for already discovered values.

## FR-14: Build and Submission

Production build:

``` text
EAS Build only
```

Binary submission:

``` text
EAS Submit only
```

## FR-15: Doctor

``` bash
zapp doctor
```

Check:

-   project;
-   Expo;
-   Node;
-   Git;
-   ASC;
-   GPC;
-   EAS;
-   authentication;
-   iOS identity;
-   Android identity;
-   workflow;
-   store readiness.

Scores are informational and MUST NOT override hard blockers.

## FR-16: Installer

``` bash
zapp install
```

MUST:

1.  detect environment;
2.  check/install supported tools;
3.  install/copy skills;
4.  install screenshot dependencies;
5.  create local configuration;
6.  avoid committing secrets;
7.  verify installation.

------------------------------------------------------------------------

# 9. Skill Suite

## Master Skill

`skills/zapp/SKILL.md`

Rules:

-   always discover before acting;
-   request the next workflow state;
-   never bypass the workflow;
-   never guess;
-   invoke specialist skills only when needed.

## App Analysis Skill

Responsibilities:

-   understand actual app purpose;
-   compare source with PRD/README;
-   identify core features;
-   produce evidence-based facts.

## iOS Publishing Skill

Responsibilities:

-   map verified facts to Apple requirements;
-   prepare ASC operations;
-   never guess bundle identity.

## Android Publishing Skill

Responsibilities:

-   map verified facts to Google Play requirements;
-   prepare Play operations;
-   never guess package identity.

## Store Content Skill

Generate:

-   titles;
-   subtitles/taglines;
-   descriptions;
-   keywords;
-   release notes;
-   screenshot copy.

## Screenshot Skill

Select:

-   strongest real screens;
-   feature ordering;
-   template;
-   copy.

It outputs a manifest; it does not render pixels itself.

------------------------------------------------------------------------

# 10. LLM Governance

Base rules:

``` text
1. Discover before deciding.
2. Prefer evidence over documentation.
3. Never invent identifiers.
4. Never create before checking existence.
5. Never guess privacy facts.
6. Never skip workflow states.
7. Never fabricate app features.
8. Return UNKNOWN when evidence is insufficient.
9. Use structured output.
10. Workflow state authorizes progression.
```

Use state-specific prompts instead of one giant prompt.

Example:

``` text
CURRENT STATE: IOS_AGE_RATING

TASK:
Resolve only Apple age-rating facts.

REQUIRED OUTPUT:
Structured schema.

FORBIDDEN:
- advancing the workflow;
- submitting the app;
- guessing unknown answers.
```

------------------------------------------------------------------------

# 11. CLI

``` bash
zapp install
zapp doctor
zapp discover
zapp analyze

zapp new
zapp update
zapp plan
zapp apply

zapp status
zapp next
zapp resume
```

Screenshots:

``` bash
zapp screenshots capture
zapp screenshots plan
zapp screenshots render
zapp screenshots validate
```

Workflow:

``` bash
zapp workflow show
zapp workflow reset
zapp workflow export
```

Mutating commands SHOULD support:

``` bash
--dry-run
--plan
--confirm
```

------------------------------------------------------------------------

# 12. Recommended Repository Structure

``` text
zapp/
├── package.json
├── README.md
├── ARCHITECTURE.md
├── PRD.md
├── tsconfig.json
├── .gitignore
│
├── bin/
│   └── zapp.ts
│
├── src/
│   ├── cli/
│   ├── discovery/
│   ├── validation/
│   ├── workflow/
│   ├── integrations/
│   │   ├── asc/
│   │   ├── gpc/
│   │   └── eas/
│   ├── screenshots/
│   │   ├── templates/
│   │   ├── renderer/
│   │   └── assets/
│   ├── state/
│   └── shared/
│
├── skills/
│   ├── zapp/
│   ├── app-analysis/
│   ├── ios-publishing/
│   ├── android-publishing/
│   ├── store-content/
│   └── store-screenshots/
│
├── workflows/
│   ├── new-app-workflow.yaml
│   ├── update-app-workflow.yaml
│   ├── ios.yaml
│   ├── android.yaml
│   └── shared.yaml
│
├── schemas/
│   ├── app-facts.schema.json
│   ├── evidence.schema.json
│   ├── workflow-context.schema.json
│   ├── screenshot-manifest.schema.json
│   └── tool-result.schema.json
│
├── store/
│   ├── shared/
│   ├── ios/
│   └── android/
│
└── tests/
```

------------------------------------------------------------------------

# 13. Understanding Score

Suggested scoring:

  Category                          Points
  ------------------------------- --------
  Core purpose identified               15
  Features verified                     20
  Platforms/config verified             15
  Permissions analyzed                  15
  Dependencies/SDKs analyzed            15
  PRD/source consistency                10
  Store requirements understood         10
  Total                                100

Thresholds:

-   90--100: high confidence;
-   85--89: sufficient with normal validation;
-   70--84: more analysis;
-   below 70: missing information.

A score NEVER overrides a required hard validation.

------------------------------------------------------------------------

# 14. New App Workflow

``` text
DISCOVER_PROJECT
    ↓
RESOLVE_EXPO_CONFIG
    ↓
BUILD_APP_FACTS
    ↓
VALIDATE_IDENTITY
    ↓
ANALYZE_CAPABILITIES
    ↓
CHECK_UNDERSTANDING
    ├─ insufficient → AGENT_ANALYSIS / NEEDS_INPUT
    └─ sufficient
          ↓
      PLATFORM_FORK
      ├─ iOS
      └─ Android
          ↓
      STORE_RESOURCES
          ↓
      STORE_CONTENT
          ↓
      COMPLIANCE
          ↓
      SCREENSHOTS
          ↓
      READINESS_VALIDATION
          ↓
      EAS_BUILD
          ↓
      EAS_SUBMIT
          ↓
      STORE_STATUS
          ↓
      COMPLETE / BLOCKED
```

------------------------------------------------------------------------

# 15. Update Workflow

``` text
DISCOVER_PROJECT
    ↓
LOAD_PREVIOUS_CONTEXT
    ↓
ANALYZE_GIT_CHANGES
    ↓
DETECT_PUBLISHING_IMPACT
    ↓
METADATA UPDATE?
    ↓
COMPLIANCE UPDATE?
    ↓
SCREENSHOT UPDATE?
    ↓
VALIDATE
    ↓
EAS_BUILD
    ↓
EAS_SUBMIT
    ↓
COMPLETE
```

------------------------------------------------------------------------

# 16. Persistent State and Auditability

Each run SHOULD create:

``` text
.publisher/runs/<run-id>/
├── context.json
├── facts.json
├── plan.json
├── actions.jsonl
├── tool-results/
└── errors.json
```

This supports:

-   resume;
-   debugging;
-   audit;
-   coding-agent recovery;
-   deterministic comparison.

------------------------------------------------------------------------

# 17. Security

Requirements:

-   secrets MUST NOT be committed;
-   private keys MUST NOT be printed;
-   logs MUST redact credentials;
-   prefer keychain/external tool credential storage;
-   local secret paths MUST be ignored;
-   reports MUST not expose secret contents.

Store mutation safety:

``` text
discover → plan → explicit apply
```

Future autonomous mode may support:

``` bash
zapp publish --auto
```

but must retain hard validation.

------------------------------------------------------------------------

# 18. Failure Handling

  Failure                  Required behavior
  ------------------------ -------------------------------------
  Missing identifier       Block
  Existing store app       Reuse
  Identity conflict        Block
  LLM invalid output       Repair/retry or block
  Metadata invalid         Return field errors
  Screenshot invalid       Re-render or block
  EAS build fails          Preserve state/logs
  Store submission fails   Preserve remote error
  Store review rejected    Record status; do not claim success

------------------------------------------------------------------------

# 19. Implementation Phases

## Phase 0 --- Foundation

-   TypeScript CLI;
-   discovery;
-   resolved Expo config;
-   facts;
-   evidence;
-   workflow persistence;
-   doctor.

## Phase 1 --- Read-only planning

-   ASC checks;
-   GPC checks;
-   EAS checks;
-   dry-run plans.

## Phase 2 --- iOS

-   bundle/app checks;
-   creation when missing;
-   metadata;
-   screenshots;
-   EAS orchestration.

## Phase 3 --- Android

-   package/store setup;
-   listing;
-   compliance;
-   screenshots;
-   EAS orchestration.

## Phase 4 --- Screenshot engine

-   templates;
-   bezels;
-   Playwright;
-   validation.

## Phase 5 --- Skills

-   master;
-   analysis;
-   iOS;
-   Android;
-   content;
-   screenshots.

## Phase 6 --- Update workflow

-   Git impact analysis;
-   targeted publishing updates.

------------------------------------------------------------------------

# 20. Risks and Limitations

## Google Play tool coverage

The final Android adapter must be validated against the actual installed
GPC tool/API. Do not promise unsupported operations.

## Privacy is not fully static

Static analysis can detect evidence but may not know every third-party
data-processing behavior. Some declarations may require explicit
confirmation.

## Screenshot navigation

Rendering is deterministic. Automatically reaching every useful screen
is harder. Initial support should allow provided screenshots and
configured navigation.

## Store policy changes

Workflow definitions and platform mappings must be versioned.

## Automation is not approval

Zapp can automate preparation and submission. Apple and Google
retain final review authority.

------------------------------------------------------------------------

# 21. Success Metrics

Initial targets:

-   **100%** of store creation actions preceded by existence checks;
-   **100%** of identity values sourced from verified project
    configuration;
-   **0** guessed bundle/package identifiers;
-   **≥95%** resume reliability after interruption;
-   **≥90%** screenshot output valid without manual pixel editing for
    supported templates;
-   **\<5** manual decisions for a normal existing app with credentials
    already configured;
-   **0** secrets printed in standard logs.

------------------------------------------------------------------------

# 22. Final Product Definition

Zapp is not another store API wrapper.

It is the controlled automation layer:

``` text
Existing Expo App
        ↓
Verified Project Facts
        ↓
Controlled AI Reasoning
        ↓
Stateful Workflow
        ↓
ASC + GPC + EAS
        ↓
Deterministic Screenshot Rendering
        ↓
Store-Ready Submission
```

The defining rule is:

> **The AI may reason, but it must not guess. The workflow may guide,
> but it must not bypass evidence. Specialist tools should execute
> platform operations.**
