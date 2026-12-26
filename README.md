# Plot Ledger

Compare two plot boundaries before carrying a revised area into a feasibility study. Plot Ledger draws an overlay, calculates area and perimeter, and exports an edge schedule with grid azimuths. It runs locally in a modern browser. No account, server, external libraries or telemetry are required.

**Try it in a minute.** [Download the source ZIP](https://github.com/bmgolden3/des/archive/refs/heads/main.zip), extract it, then open `index.html` in a browser. Keep the JavaScript and CSS files beside it. Select **Try revision** to overlay two fictional drawings. A dashed line marks the original boundary.

| Drawing | Area | Perimeter |
| --- | ---: | ---: |
| [Courtyard](examples/courtyard.csv) | 714 m² | 116.485 m |
| [Revised courtyard](examples/revision.csv) | 774 m² | 116.485 m |

Moving the inside corner adds 60 m² without changing the perimeter. To see the effect on a preliminary estimate, enter a 10% deduction and an FSI of 2.5. The revised net area is 696.60 m². Applying FSI to it gives 1,741.50 m² of floor area. Changing the basis to gross gives 1,935.00 m².

## Review a drawing

1. Paste X,Y pairs in boundary order, or import a CSV or text DXF. Use an east-positive X axis and a north-positive Y axis. Check the coordinate unit before reading any result.
2. Select **Keep current as reference**. Import or paste a revision on the same grid and origin. Compare the overlay and signed changes in area and perimeter.
3. Use **XY CSV** to save the current points, **Edges CSV** to save the lengths and azimuths, or **Outline DXF** to export a closed polyline. All three exports use metres. **Print / PDF** opens the browser print dialog.

Work stays in the current page. Export before reloading or closing it. Printouts can include the drawing label, file name and coordinates. Check them before sharing.

## Input and calculation details

- Use 3 to 500 vertices of one simple planar boundary without holes. The first point may be repeated once at the end. The final edge closes automatically. Crossings, self-contact and backtracking are rejected.
- Coordinates must use the same local or projected grid. Convert latitude and longitude to projected coordinates before import. There is no georeferencing, alignment or terrain correction.
- CSV accepts two decimal numbers per row and an optional `X,Y` or `Easting,Northing` header. Use decimal points and omit thousands separators. Spaces, tabs and semicolons also work as delimiters. The text limit is 100,000 characters.
- DXF accepts text files up to 5 MB with straight, closed, zero-width model-space `LWPOLYLINE` entities and the default normal. Export the boundary from CAD first if the drawing uses arcs, blocks, splines, legacy polylines or DWG. Choose one outline when several qualify. Check the layer and vertex count. Other entity types are ignored.
- Units are metres, millimetres, centimetres, international feet or inches. The app reads supported DXF `$INSUNITS` values. For CSV or an unrecognised DXF unit, choose the unit of the original numbers. Changing the selector reinterprets those numbers.
- Area uses the shoelace formula after shifting to a local origin. The edge schedule uses clockwise azimuths from grid north. One var is defined here as one square yard (9 ft²). Display values are rounded. Calculations use unrounded values. Dense drawings can omit diagram labels, so use the schedule for the full list.
- The floor area estimate multiplies the selected area by your FSI or FAR. Verify deductions, floor area rules, survey boundaries and permissions independently. This tool does not check planning regulations or establish legal boundaries.

## Development

This is the initial public version, 0.1.0. All example geometry is fictional. To run the geometry and file-format tests or build a single portable HTML file, use Node.js 20 or later from this directory.

```sh
node --test tests/geometry.test.js
node build.js PlotLedger.html
```

No package installation is needed. Test a change with both CSV and DXF versions of the [examples](examples). To report a problem, include the browser, units, expected result and a minimal fictional boundary. Keep client drawings, addresses, identifiers and real survey coordinates out of issues and pull requests. Contributions with a reproducible regression test are welcome.

## License

[Apache License 2.0](LICENSE)
