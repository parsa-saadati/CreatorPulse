# CreatorPulse design system

The interface supports English and Persian. A brand needs to review a film and know what that approval will cost. A creator needs to understand the brief, the next action and how much a video can earn.

## Direction

Use an outdoor photography studio as the theme. A camera frame and a waveform mark carry the identity. The sign-in photograph has the strongest color on the page. Inside the app the same deep teal, orange and pale sky tones connect campaign artwork, charts and controls.

Two compositions were considered.

```
A    | wordmark              |                                |
     | sign-in fields        |       editorial frame          |
     | submit                |       with a short caption     |
     | brand  |  creator     |                                |

B    |                 wordmark                |
     |         centered access panel           |
     |         stacked demo controls           |
```

Use A on desktop. A centered box would hide the subject matter and bury the demo choices. Keep the fields on a plain canvas and make both demo roles visible together. On phones, put the form first. Follow the reading direction and align comparable amounts consistently.

```
     | mark   | workspace name             | role switch | user |
     | nav    | page title                         primary task |
     |        | measures or available briefs                    |
     |        | review queue, activity or earnings              |
     |        |             [ centered task dialog ]           |
```

Use one centered task dialog at a time, with a nested confirmation for discarded edits, zero-dollar submissions and irreversible budget increases. Feedback stays next to the video. A creator sees the live estimate next to the view count. Prioritize the pending review queue and campaign discovery over generic welcome screens.

## Tokens

| Token | Value | Usage |
| --- | --- | --- |
| Ink | #142C2B | Headlines, primary reading |
| Pine | #09584F | Primary actions, active navigation |
| Ember | #F77543 | Waveform and chart accents |
| Mist | #F5F8F7 | Workspace canvas |
| Paper | #FFFFFF | Form and table surfaces |
| Slate | #586D6B | Supporting text |

Use locally bundled Manrope for the wordmark and display headings and DM Sans for controls and data. Headings range from 22 to 44 px, body copy from 14 to 16 px, metadata from 12 to 13 px. Use tabular figures and USD with two fractional digits. Use a 4 px spacing unit, 10 px field corners, 16 px content panels and 24 px photographic frames.

## Language and forms

English uses the type pair above. Persian uses the supplied Morabba Pro variable web font for headings, Vazirmatn for body copy and controls, and the original Latin wordmark. Account names, campaign data and feedback stay in their original language. Check the font license before redistribution. Logical CSS properties follow the reading direction. Locale preferences live in `cp-lang` on this device.

The date control combines [DayPicker](https://daypicker.dev/v9/changelog) with Radix Popover and a 24-hour local time selector. Use the Persian calendar for Persian. The payment model and platform use [Radix Select](https://www.radix-ui.com/primitives/docs/components/select) with keyboard navigation. The account type cards retain native radio semantics and use custom styling.

## Interaction contract

- Actions have visible focus, text labels or accessible names and a pending state. Labels stay visible when typing. Explain errors beside the control and keep input on failure.
- Indicate state with text plus color. Green means active or paid, amber means pending or needs attention, blue means submitted and red means rejected or failed.
- Use links for navigation and buttons for mutations. Sync section and filters with browser history. Use centered Radix dialogs for the campaign, submission, review and payment flows. Confirm unsaved edits with an alert dialog when dismissing a form inside the app. Reloading the document or closing the browser tab discards unsubmitted edits. Respect reduced motion.
- Collapse the side rail to a mobile menu with a 90-degree trigger rotation. Reflow table rows to labeled lists. Keep primary controls at least 44 px high and avoid horizontal page scrolling at 320 px.
- Scope queries to a session. Account changes clear the previous workspace. Load independent data together, load charts and editors on demand and reverse optimistic changes on failure.
- Before approval show the estimated charge, rate breakdown and remaining balance. Keep a blocked submission in review. Show one shortage message with the exact difference. Increasing the cap and approving a video require separate actions. Marking an external payment needs a separate confirmation. Never imply that the app has transferred funds.
