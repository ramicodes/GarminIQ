# Product

<!-- impeccable:product-schema 1 -->

## Platform
web

## Users
Individual Garmin users who want to understand their health and training trends in context.

## Product Purpose
Cadurel helps people review wearable health and activity data, compare signals over time, and understand how those measures relate. Success means making personal records easier to explore without presenting them as diagnosis or a guaranteed lifespan forecast.

## Positioning
Cadurel combines Garmin Personal API records with user-entered profile context in a private, account-scoped dashboard.

## Operating Context
Users sign in to a personal dashboard with Today, Trends, Training, Calendar, Weekly, Guide, an optional AI assistant, Settings, and a Garmin Personal API connection. Users can sync recent data and maintain their profile inside the app.

## Capabilities and Constraints
The application uses Next.js, TypeScript, PostgreSQL, Prisma, and Garmin Connect Personal API. Garmin authorization is separate from Cadurel sign-in. Health readings and wearable scores are informational; proprietary scores are not clinical diagnoses. Age, height, and weight do not support precise individualized medical targets, and BMI is a screening measure rather than a diagnosis. The optional assistant is the only feature that sends health data to an external AI service, and only after the person agrees on its page.

## Brand Commitments
On 2026-12-29 the user replaced the earlier Fluent, light-gray and teal look with a bold, interactive one: dark by default with a light theme, a slowly moving background, large type and one fixed colour per signal (violet for sleep, rose for heart, amber for movement, teal for readiness). A colour names a signal and never means good or bad.

## Evidence on Hand
The repository includes Garmin Personal API integration, a user-scoped dashboard, correlated synthetic seed records, and optional user-entered age, height, and weight used for informational context. Garmin provider access depends on issued Personal API credentials and eligibility.

## Product Principles
- Keep each user's profile and health records scoped to their account.
- Prefer longitudinal, personal context over unsupported universal wearable thresholds.
- Separate consensus guidance, device-defined scores, and expert perspectives.
- Explain uncertainty and missing data rather than inferring a healthy or unhealthy state.

## Accessibility & Inclusion
Use clear labels, keyboard-accessible controls, responsive layouts, and direct language. Educational content must avoid stigma and distinguish adult BMI screening from child and teen assessment.
