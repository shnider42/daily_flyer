# Lights in the windows — playable interwar preview

Version: **1.5.0-preview.1**, 11 December 2026. Branch: `feat/reckoning-interwar-slice`.

This is a separate review build. The established game and its Render service remain on version 1.4.0 while the user tests the WWI HUD and artillery changes. The preview does not implement WWII systems or multiplayer.

## Enter the visit

Use **Walk the neighborhood · preview** on the title menu. If a preview is unfinished, the button becomes **Continue neighborhood preview**. It opens directly in Karl's workshop without moving the main campaign checkpoint.

The same activity is available from **Chapter select → The years between → Walk the neighborhood**. The existing chapter text, historical record, and 1932 response to Ernst remain available. Finishing the walk does not choose a response or set `verifyNews`.

## The two visits

In **1926**, read the repair order at the workshop bench, collect the tool roll, cross the courtyard, speak with Frau Keller, and inspect her table lamp. Rotate five visible brass contact plates into a continuous path around the empty space. The activity checks reciprocal connections, both terminals, and every plate; it has no timer. When the contacts join, choose **Switch lamp on**. The lamp changes in the actual room and stays working on the later visit.

A delivery worker may knock as the job finishes. The player can speak with them, decline, or continue back to the workshop. All routes can finish quietly. This first slice establishes ordinary life; it has no hidden attack or combat sequence.

Return to the workshop ledger. The next visit is explicitly dated **1930**. The same customer postpones another small job. Return with the note and leave the entry open. The district keeps its layout but has fewer packages, fewer work entries, dimmer shop windows and fewer passing pedestrians.

Frau Keller and the district are fictional. The place is not presented as a reconstruction of Berlin or any real street. The wider chapter's institutional historical sources remain the evidence for its documented context.

## Controls and presentation

- **Phone:** one walking stick and one contextual interaction button. Size, transparency and handedness share the existing preferences. Tapping clear ground also requests a safe walking route.
- **Desktop:** saved movement and interaction bindings, with arrow-key movement fallback. Click clear ground to walk. Default E interacts; Escape pauses.
- **Work note:** opens the current task and inventory in a paused view. A district sketch shows Karl's position and the connected rooms.
- **Dialogue and repair:** stop walking without disabling their own choice and puzzle buttons. Closing notes or returning from settings releases held actions.
- **Sound:** room/street ambience, subdued footsteps, mechanical plate clicks, the lamp switch and the optional knock. No synthesized speech or invented archival audio.
- **Motion:** reduced-motion mode stops ambient animation and decorative walking. Gameplay, dialogue and the repair remain usable.

The camera follows Karl through a cutaway workshop, courtyard, customer room and street. Static art and furniture are cached; the main render buffer caps DPR at 1.5 and approximately 3.7 million pixels. This is an implementation limit, not a measured phone frame rate.

## Save behavior

The main campaign can store a versioned optional `interwarEpisodes['years-between']` checkpoint. Existing saves without that field still load. Task progress and partial or connected repair states restore without replaying payment, dialogue choices or completion callbacks.

Title-menu preview progress uses the separate local-storage key `dfe-reckoning-neighborhood-preview-v1`. It never replaces `dfe-reckoning-campaign-v1`. Chapter exploration continues to preserve campaign decisions. Each Render origin has its own browser storage.

## Verification and limits

The full suite passes **88 tests**, including all existing WWI, audio and save tests. Added checks cover the four quiet/delivery continuations, collision and route reachability, proximity, actual spatial circuit connectivity, checkpoint validation/restoration, independent touch fingers, canceled input, live model/panel interaction, and preview-save separation.

The static build validates all module syntax, the 22 chapters and their source references, and the shipped recording hashes. Headless Canvas2D renders have been inspected at 390×664, 844×390 and 2560×1440. The live preview is checked separately after deployment. Physical iPhone Safari performance, touch feel and listening quality remain hands-on validation tasks.

This slice is intended to answer three practical questions: is walking and doing a small useful job enjoyable; does revisiting the same place communicate change; and does the story remain readable without covering normal movement with text? Expand the district after those are assessed.
