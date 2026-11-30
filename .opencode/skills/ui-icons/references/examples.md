# Implementation examples

Every example uses Lucide outline icons at 18px with `strokeWidth` 1.75, colored by `currentColor`. Swap sizes using the table in SKILL.md if the context differs.

## Contents

1. Install and import per framework
2. Reference sidebar: React + Tailwind
3. Reference sidebar: plain HTML + CSS (CDN)
4. Icon-only buttons
5. Native platforms

## 1. Install and import per framework

Pin exact versions. Any release at least two weeks old is a safe pick; the examples use 1.70.0.

**React / Next.js**

```bash
npm install lucide-react
```

```jsx
import { House } from "lucide-react";
<House size={18} strokeWidth={1.75} aria-hidden="true" />
```

**Vue 3**

```bash
npm install @lucide/vue
```

```vue
<script setup>
import { House } from "@lucide/vue";
</script>
<template>
  <House :size="18" :stroke-width="1.75" aria-hidden="true" />
</template>
```

**Svelte**

```bash
npm install @lucide/svelte
```

```svelte
<script>
  import { House } from "@lucide/svelte";
</script>
<House size={18} strokeWidth={1.75} aria-hidden="true" />
```

**Angular:** `@lucide/angular`. **React Native:** `lucide-react-native` (same component names and props as React).

The older packages `lucide-vue-next`, `lucide-svelte` and `lucide-angular` are deprecated; don't add them to new code.

**Plain HTML (no build step)**

```html
<i data-lucide="house" aria-hidden="true"></i>

<script src="https://cdn.jsdelivr.net/npm/lucide@1.70.0/dist/umd/lucide.min.js"></script>
<script>
  lucide.createIcons({ attrs: { width: 18, height: 18, "stroke-width": 1.75 } });
</script>
```

`createIcons` replaces every `[data-lucide]` element with the inline SVG. Call it again after adding elements dynamically. If the page can't load external scripts, copy the SVG markup for each icon from lucide.dev (or `node_modules/lucide-static/icons/<name>.svg`) and inline it; don't redraw it.

**shadcn/ui** projects already ship `lucide-react`; use it directly.

## 2. Reference sidebar: React + Tailwind

This reproduces the clean dashboard sidebar look: neutral rows, outline icons in the label's color, a soft accent pill for the active item.

```jsx
import { useState } from "react";
import {
  House, Wallet, CreditCard, RefreshCw, User, Package, KeyRound, ChartColumn,
} from "lucide-react";

const NAV = [
  { id: "home", label: "Home", icon: House },
  { id: "balances", label: "Balances", icon: Wallet },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "subscriptions", label: "Subscriptions", icon: RefreshCw },
  { id: "customers", label: "Customers", icon: User },
  { id: "products", label: "Products", icon: Package },
  { id: "access", label: "Access", icon: KeyRound },
  { id: "revenue", label: "Revenue", icon: ChartColumn },
];

export default function Sidebar() {
  const [active, setActive] = useState("home");

  return (
    <nav className="w-60 border-r border-zinc-200 bg-white p-3">
      <ul className="space-y-0.5">
        {NAV.map(({ id, label, icon: Icon }) => {
          const isActive = id === active;
          return (
            <li key={id}>
              <button
                onClick={() => setActive(id)}
                aria-current={isActive ? "page" : undefined}
                className={[
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[15px] transition-colors",
                  isActive
                    ? "bg-violet-50 font-semibold text-violet-700"
                    : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900",
                ].join(" ")}
              >
                <Icon size={18} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
```

Notes on what makes it work:

- The `Icon` has no color of its own; the button's `text-*` class colors both icon and label, so active and hover states can't drift apart.
- Active state = background + text color + weight. The icon component stays the same.
- `shrink-0` and a fixed `size` keep every label aligned at the same x position.

## 3. Reference sidebar: plain HTML + CSS (CDN)

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  :root {
    --text: #3f3f46; --text-strong: #18181b;
    --hover-bg: #f4f4f5; --active-bg: #f3effe; --active-text: #6d28d9;
    --border: #e4e4e7; --surface: #ffffff;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --text: #d4d4d8; --text-strong: #fafafa;
      --hover-bg: #27272a; --active-bg: #2e1f4d; --active-text: #c4b5fd;
      --border: #27272a; --surface: #18181b;
    }
  }
  body { margin: 0; font-family: Inter, system-ui, sans-serif; background: var(--surface); }
  .sidebar { width: 240px; padding: 12px; border-right: 1px solid var(--border); }
  .sidebar ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .nav-item {
    display: flex; align-items: center; gap: 12px;
    padding: 8px 12px; border-radius: 8px;
    color: var(--text); text-decoration: none; font-size: 15px;
  }
  .nav-item:hover { background: var(--hover-bg); color: var(--text-strong); }
  .nav-item[aria-current="page"] {
    background: var(--active-bg); color: var(--active-text); font-weight: 600;
  }
  .nav-item svg { width: 18px; height: 18px; flex-shrink: 0; }
</style>
</head>
<body>
<nav class="sidebar">
  <ul>
    <li><a class="nav-item" href="#" aria-current="page"><i data-lucide="house" aria-hidden="true"></i>Home</a></li>
    <li><a class="nav-item" href="#"><i data-lucide="wallet" aria-hidden="true"></i>Balances</a></li>
    <li><a class="nav-item" href="#"><i data-lucide="credit-card" aria-hidden="true"></i>Payments</a></li>
    <li><a class="nav-item" href="#"><i data-lucide="refresh-cw" aria-hidden="true"></i>Subscriptions</a></li>
    <li><a class="nav-item" href="#"><i data-lucide="user" aria-hidden="true"></i>Customers</a></li>
    <li><a class="nav-item" href="#"><i data-lucide="package" aria-hidden="true"></i>Products</a></li>
    <li><a class="nav-item" href="#"><i data-lucide="key-round" aria-hidden="true"></i>Access</a></li>
    <li><a class="nav-item" href="#"><i data-lucide="chart-column" aria-hidden="true"></i>Revenue</a></li>
  </ul>
</nav>
<script src="https://cdn.jsdelivr.net/npm/lucide@1.70.0/dist/umd/lucide.min.js"></script>
<script>lucide.createIcons({ attrs: { "stroke-width": 1.75 } });</script>
</body>
</html>
```

## 4. Icon-only buttons

Icon-only controls need a visible hit area, a label for screen readers and usually a tooltip.

```jsx
<button
  aria-label="Delete product"
  title="Delete product"
  className="inline-flex size-9 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
>
  <Trash size={18} strokeWidth={1.75} aria-hidden="true" />
</button>
```

For a destructive action, color the icon red only on hover or inside a confirmation, not at rest; a column of red icons is as loud as a column of filled ones.

## 5. Native platforms

- **iOS / SwiftUI:** SF Symbols in the default (outline) style, weight `.regular` or `.medium` to match the label's weight: `Image(systemName: "house")`. Tab bars may use the `.fill` variant for the selected tab, which is the platform convention.
- **Android / Compose:** Material Symbols *Outlined* with weight 300 and grade 0 to get the thin look; the default Material Icons set is filled and heavy. Bottom navigation may use FILL 1 for the selected item.
- **Flutter:** a maintained Lucide port from pub.dev, or Material Symbols Outlined (weight 300) via the `material_symbols_icons` package.
- **Cross-platform React Native:** `lucide-react-native`, same rules as the web.
