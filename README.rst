Pixel Alchemy
============================================================

**English** · `简体中文 <README.zh-CN.rst>`_

Turn portraits, characters, items and landscapes into pixel art at a size you choose. Crop the image, pick a palette and touch up individual pixels. Export a transparent PNG or make a numbered fuse bead pattern with a shopping list. Everything runs in your browser, without an account.

`Open the editor <https://orilian.github.io/pixel/>`_ · `Download the offline edition (210 MB) <https://github.com/orilian/pixel/releases/latest/download/PixelKit-offline.zip>`_ · `Releases and checksums <https://github.com/orilian/pixel/releases/latest>`_

**Free for personal, non-commercial use.** Organizational use, commercial use and redistribution require prior written permission.

Make your first sprite
------------------------------------------------------------

Click **English** below the canvas to switch languages. The editor remembers your choice in this browser. Follow the four numbered controls in the screenshot. To start with the swordsman shown here, expand the examples menu below the canvas on the left and choose the first sample.

.. image:: docs/guide/en/start.png
   :alt: Four numbered controls for importing an image, setting its aspect ratio, comparing styles and exporting a PNG.

1. **Import an image.** Click the top-right button, drop a file onto the editor or paste a PNG, JPEG or WebP image. To convert just part of the image, crop it and apply the selection.
2. **Set the canvas size.** Choose 4:3 and enter 128 for the width to get a 128 × 96 sprite. Fill the frame for a close-up, or fit the whole image to keep the sword in view.
3. **Compare styles.** Open the style picker above the canvas and choose Arcade Duel for the look shown here. Use the 1:1 preview below the canvas to check the sprite at actual size.
4. **Export a PNG.** Choose 1× for the original 128 × 96 pixels, or 4×, 8× or 16× for a larger image. The longest exported edge is capped at 4,096 pixels.

Each canvas dimension can range from 1 to 512 pixels. Keep the source aspect ratio, choose 1:1, 4:3, 3:2, 16:9 or a portrait equivalent, or set the width and height independently.

Use the arrows in Settings to undo or redo changes, including applied touch-ups. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z also work in the retouch and selection and layer panels. Applying a crop, selection or layer layout starts a new settings history. Save a project before leaving. A PNG export does not save editable changes. Use Feedback to preview and copy optional diagnostics for a public GitHub issue.

Choose colors and make a fuse bead pattern
------------------------------------------------------------

To use fewer bead colors, try an 8- or 12-color palette with dithering off. Check that the eyes and outline still read clearly. You can extract 4, 8, 12, 16, 24, 32, 48 or 64 colors, keep the original colors, or choose from 12 fixed palettes including Berry Cream, Celadon Mist and Neon District.

Click the **bead pattern** button beside PNG export. The pattern includes your applied touch-ups. Each cell represents one bead. Pixels below 50% opacity stay empty. Changing pattern settings leaves your pixel art intact.

.. image:: docs/guide/en/beads.png
   :alt: A 32 × 32 fox pattern uses 539 beads in 18 colors. The legend lists quantities by color number.

1. **Choose a pegboard.** Select a square board with 29, 32, 50 or 58 pegs per side. Larger designs split across boards labeled by row and column. Enable horizontal mirroring if you need to lay out the design in reverse.
2. **Match your beads.** Keep the artwork's colors (up to 64), use the generic 48-color palette or paste your own bead codes and hex values, one pair per line. The editor finds the closest available colors. Cell numbers refer to the same legend across all boards. The generic palette uses no manufacturer codes.
3. **Export the pattern.** Choose PNG for the whole design, CSV for quantities or PDF for one A4 page per board. Each page lists totals for the entire design. The PDF is a visual guide and does not print at pegboard scale. Finished dimensions are estimates based on the grid and bead diameter.

Example palette entries::

   A01 #FFF8DE
   B02 #251E30

Use pixel art as a style reference
------------------------------------------------------------

Open the style picker and try the sample battle map to compare six treatments of the same image. You can also import one to six references of your own before loading the source image.

.. image:: docs/guide/en/looks.png
   :alt: Six versions of the swordsman. The bottom middle uses the reference palette, and the bottom right also adapts shading, outlines and color clusters.

- **Match colors only.** Choose the bottom-middle preview to use the reference palette.
- **Match shading and shapes.** Choose the bottom-right preview. If the eyes or sword tip disappear, reduce color clustering.
- **Try a preset.** Sunny Town uses warm colors and broad shapes. Arcade Duel emphasizes contrast. Steel Front adds bright metallic edges.

Keep characters, weapons and effects
------------------------------------------------------------

In the composition panel, detect the character and remove or soften the background. Select a weapon by clicking it with the AI object picker. Sample a glow to keep the effect. Brush missing areas back in or erase unwanted selections. For small faces, draw a box around the face and run landmark detection to preserve the eyes and brows.

.. image:: docs/v4/layout.png
   :alt: The layer editor shows the character, item and effect separately, with the background hidden.

Apply the selection, then open the layer editor to show, hide, reorder, move or resize each layer. Check the hand after moving a weapon. Previously hidden parts of the image stay empty.

Touch up individual pixels
------------------------------------------------------------

.. image:: docs/guide/en/paint.png
   :alt: Pixel editor at 200% zoom, with eyedropper, brush, eraser, undo and redo controls on the right.

Scroll to zoom and hold Space while dragging to pan. Sample a nearby color with the eyedropper, reconnect broken lines with the brush and erase stray pixels. Apply your edits before exporting. The grid and preview background stay out of the exported image.

**Clean up** is on by default for new Smart Fidelity projects with a limited palette and dithering off. It merges rare, similar shades, removes weak isolated patches and reconnects short breaks in outlines. The counters show the number of colors before and after cleanup and the number of changed cells, before manual edits. Toggle it to compare. Projects saved before v1.3 open with cleanup off.

**Quick fixes**

- **Too much visual noise?** Turn off dithering, merge similar colors and try 8, 16 or 24 colors. You can also choose a fixed palette or keep the original colors.
- **Heavy outlines?** Compare natural outlines with outlines off. If your source already has bold lines, try turning off additional outlines.
- **Lost facial detail?** Crop closer and compare Smart Fidelity with Detail Priority. For landscapes, try smooth downscaling.

Save projects, protect your work and use the editor offline
------------------------------------------------------------

**Save a project to keep editing. Share a PNG to show the result.** Before closing or refreshing the tab, save a ``.pixelkit`` file. Open it later to resume editing. Project files contain the full source image, including cropped-out areas, layers, touch-ups and potentially reference thumbnails.

Image processing and AI inference run locally. The editor does not upload your artwork or save projects in the cloud. GitHub Pages hosts the web edition and logs visitor IP addresses. Basic conversion requires no model downloads. First use of character detection, object selection and facial landmarks downloads about 187 MB, 25 MB and 24 MB respectively. Some components are shared.

For offline use, extract **PixelKit-offline.zip** completely and open **index.html** in desktop Chrome or Edge. Keep all files together, including the **ai-pack** folder. GitHub's automatic source code archives omit the full offline models.

License and attribution
------------------------------------------------------------

- **Software.** Starting with v1.1.1, the project's own components are covered by the `personal use license (Chinese) <LICENSE>`_. You may share the official links. Third-party components retain their own licenses.
- **Artwork.** Make sure you have permission to use the source images, references and color charts. Existing rights still apply to pixel art, patterns and physical items. Processing your work grants the project no rights to it.
- **Credits.** See the `sample artwork records <docs/legal/examples.txt>`_ and `third-party notices <https://orilian.github.io/pixel/rights.html#third-party>`_ in Chinese. The offline edition includes these notices in ``rights.html``.
- **Rights and permissions.** Use `GitHub Issues <https://github.com/orilian/pixel/issues/new?template=rights.yml>`_ to report a rights concern or request permission. Issues are public. Please keep identity documents, contracts, private contact details and unpublished artwork out of your submission.
