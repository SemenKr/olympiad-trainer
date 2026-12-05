# Learner UI polish v1

The owner reported positive initial learner feedback. The earlier learner notes also describe broadly positive feedback and difficulty finding Finish. That observation informed the existing in-context Finish prompt. The polish keeps both Finish controls and the established actions in place. [First learner feedback and Finish design](finish-encouragement-v0.md)

Independent baseline inspection on merged main `50adb118c715b7a54c51d97efef9fe11e42ed0e2` found wrapped length labels on phones and misaligned navigation and form widths on desktop. QA also found edge-to-edge Practice fallback states with touching default controls, duplicate task position labels, an inactive answer button styled like a primary action, unused space on returning Home, full-width desktop catalog shortcuts, and an unstyled Progress recommendation link.

The Practice selector now groups the native radio inputs into three equal choices with a clear number and selected state. On wide screens the two adaptive actions share a row. On narrow screens the adaptive action precedes the fixed alternative in a vertical stack. The existing default, options, retry and keyboard operation remain available. Practice fallback states use a contained layout and the same action styles as the selector. Active Practice displays task position once and gives the next available action visual priority. Home retains a reserved loading footprint with less unused space. Catalog shortcuts sit together when space allows, Progress recommendation links have visible focus, and Summary uses tighter mobile spacing. The identity gate uses the same surface and practical action sizes as other learner entry states.

Browser review covered Home, fixed and adaptive Practice, the pack catalog, Pack, Transfer, Review, Summary, Progress, Simulation, Recovery and Sources. Checks used synthetic learners and isolated PostgreSQL.

## Before and after

| View | Merged main | UI polish |
| --- | --- | --- |
| Practice selector, 390 × 844 | [Before](ui-polish-v1/mobile-selector-before.png) | [After](ui-polish-v1/mobile-selector-after.png) |
| Practice selector, 1280 × 900 | [Before](ui-polish-v1/desktop-selector-before.png) | [After](ui-polish-v1/desktop-selector-after.png) |
| Unavailable Transfer, 1280 × 900 | [Before](ui-polish-v1/desktop-transfer-before.png) | [After](ui-polish-v1/desktop-transfer-after.png) |
