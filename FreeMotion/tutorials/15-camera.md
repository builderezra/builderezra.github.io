# Add a camera and pan across your scene

You'll be able to move the whole scene as if a camera were filming it.

1. If you see a single timeline row with an edit panel under it, tap the back arrow at the top left **once** to deselect. (With nothing selected it goes Home.) Then tap the row that says "Tap to add a layer". <!-- look instead: 1. If you see a single timeline row with an edit panel under it, tap the back arrow at the top left **once** to deselect. (With nothing selected it goes Home.) Then tap the **+** at the top of the timeline. -->
2. Tap the **Elements** tab, then **Camera**. If you can't see it, swipe the tiles. This is a virtual camera inside your project, not your phone's camera.
3. A **Camera** layer appears and nothing changes yet. Adding another one later makes a cut: it films from the playhead on.
4. With the camera selected, open **Position / Scale**. **Move** (the button with the four arrows) should be lit. If it isn't, tap it once. (Tapping it while it's lit switches to the anchor point and hides the diamond. Tap it again to come back.)
5. Slide the timeline to the start. Tap the big diamond, next to the round red **Record** button. That is your first keyframe.
6. Slide later, tap the big diamond again, then tap the **X** number and type a clearly different number. Press Return.
7. Slide back to the start and quick-tap the time counter. The whole scene pans.
8. Open **Moves** for ready-made ones, or **Lens** for more. It has four tabs: **Angle**, **Focus**, **Haze** and **Motion**. On **Motion**, turn on **Motion blur** to smear the scene while the camera moves. The **?** beside the tab's name shows this page.

**Angle**: Field of view is the lens. Wide (90° and up) pushes layers at different depths apart and gives a pan real parallax. Narrow (20°) flattens the scene almost to 2D. Distance moves the camera in and out. It is the camera's own Z the other way round (a Distance of 500 is a Z of -500), so to animate it, tap the small diamond on the **Z** box in Position / Scale.

**Focus**: turn on **Focus blur** to soften layers by their depth. Focus distance is the Z that stays sharp. Depth of field is how far either side of it also stays sharp; past that the blur grows.

**Haze**: turn on **Haze** to wash far layers towards a colour, for fog, dusk or underwater. A layer at the Near distance is untouched, at the Far distance it is the haze colour, and in between it fades across.

**Motion Blur**: Shutter is how long the shutter stays open (0.5 is what film uses). Samples is how many slices are averaged: more is smoother and slower. It costs nothing while the camera is still. It only smears the camera's own moves: a layer's own movement is Motion Blur (Object), and movement made by an effect is Motion Blur (Footage).

On a computer: the same. Click an empty spot in the timeline first so the Add panel shows at the bottom left.

Tip: Field of view, Distance, Focus blur and Haze only matter when layers sit at different depths. Drag **Depth** on **Angle** up first, or give a layer a Z value in Position / Scale.

If it doesn't work: If nothing moves, check the camera is the selected layer when you set the keyframes, not one of your clips.
