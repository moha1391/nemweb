<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Generated customer websites are structured data (`Site` in src/lib/site.ts) rendered only through src/components/site-renderer.tsx — never generated source code; keeps output validated and editable.
- Customer site colors come from site data via scoped CSS vars in the renderer; builder UI uses only design tokens in src/styles.css.
- A site's theme is its design DNA (`Design` in src/lib/design/dna.ts): layout, font pair, palette, shape, imagery and rhythm are separate genes. New sites are picked to fit the customer's personality and to differ from existing sites in the same industry; never reintroduce one fixed theme per industry.
- Imagery: a section's empty `image` means generated SVG graphics in the site's own style (src/lib/design/art.ts); an uploaded photo always wins.
- Generated content must not invent facts: no made-up reviews, prices or numbers. Leave them empty and let `missingContent()` prompt the customer.
- Pricing plans live in src/lib/plans.ts only, so prices stay configurable in one place.
- Sites persist in localStorage for the prototype (src/lib/site.ts load/save helpers) — swap these helpers for Cloud when auth is added.
