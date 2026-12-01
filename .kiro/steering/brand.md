---
inclusion: fileMatch

fileMatchPattern: "src/**/*.tsx"
---

# Brand: match CureSync

Lazarus uses CureSync's look and feel. The source of truth is the CureSync Figma file (file key qCukNc7Kl4JsAPrJLOwbLg). Before building a screen, read the matching frame below with the Figma MCP tools and match its layout, spacing and components. Write every component fresh.

Colours (theme tokens in src/app/globals.css)

- brand: 700 #02D1E4 (primary button fill), 600 #02A2B1 (active, hover), 800 #01747E (brand text, links, outline buttons), 900 #01464C, 300 #B3F8FE, 200 #E6FDFF

- ink: #272830 (headings and body), muted #6C7084, placeholder #A2A5B3, on-brand #001719 (text on teal buttons)

- surface: #FFFFFF, subtle #F7F7F8, dark #272830

- border: #DBDCE1, divider #EAECF0

- status: error #F04438, warning #F38744, success #027A48 on #ECFDF3, info #175CD3 on #EFF8FF

- accents, sparingly: purple #C608E9, blue #0647F7, navy #0F2A43

Type: Geist, weights 400, 500, 600. Sizes (px / line height): h3 32/40, h4 28/38, h5 24/32, h6 20/32, body-lg 18/28, body 16/28, body-sm 14/22, body-xs 12/19, badge 12/18.

Spacing scale: 2, 4, 8, 12, 16, 20, 24, 40, 64. Page padding 16. Buttons 50 tall. Touch targets at least 44.

Radius: 8 for inputs and chips, 16 for cards, 20 to 24 for sheets and large cards, full for pills and avatars.

Shadows: xs 0 1px 2px rgba(16,24,40,0.05); lg 0 12px 16px -4px rgba(16,24,40,0.08) plus 0 4px 6px -2px rgba(16,24,40,0.03).

Icons: thin line icons like the Vuesax linear set in Figma; lucide-react at stroke width 1.5 is fine.

Avatars: initials on brand 200. No photos.

Files in public/brand: logo-curesync.webp (colour, for light backgrounds), logo-curesync-white.svg (for dark or teal backgrounds), texture-teal.webp, texture-banner.webp, texture-appointment-card.webp, wave-texture.png, wave-hero-desktop.svg, wave-hero-mobile.svg, illustration-records.webp, illustration-shield.webp.

Figma frames (node ids)

- Patient: Find doctors 59193:56871, Doctor profile 59819:15458, Book appointment (virtual) 59193:56998, Booking confirmed 59707:14692, Dashboard empty state 59193:61451, Call green room 59930:23433, Call 59930:23342, Health record overview 59193:60856 (empty 59193:60753), Prescription detail 59193:60344, Welcome 61023:180320.

- Components: Buttons 3359:75400, Navigation 3360:93715, Tabs 3359:82059, Modal 3429:871, Alerts and toasts 3408:2787.

- Doctor screens have no mobile designs. Build them from the same components; Web / Doctor / Lab tests (61557:178608) shows the desktop doctor layout.

Kiroween touches: keep the CureSync look. Spooky elements only on the landing page and empty states (for example a faded paper hospital folder that glows teal as it comes back to life), never on screens used during care.
