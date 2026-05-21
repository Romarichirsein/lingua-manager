---
name: tailwind_v4_vscode_integration
description: Fix for "Unknown at rule @theme/@plugin/@apply" warnings in VS Code when using Tailwind CSS v4.
---

# Tailwind CSS v4 VS Code Warnings

## Problem
You see warnings in your `globals.css` or other CSS files like:
- `Unknown at rule @theme`
- `Unknown at rule @plugin`
- `Unknown at rule @apply`

This happens because VS Code's built-in CSS language server does not recognize the new Tailwind v4 at-rules. The CSS is perfectly valid for Tailwind, it's just an editor warning.

## Solutions

### Option 1: Install Tailwind CSS IntelliSense Extension
1. Install the official "Tailwind CSS IntelliSense" extension in VS Code.
2. The extension provides support for Tailwind-specific rules and fixes most of these warnings automatically.

### Option 2: Change Language Mode
Change the language mode of the file from "CSS" to "Tailwind CSS".

### Option 3: Suppress VS Code CSS Warnings
Open your VS Code `settings.json` and add:
```json
"css.lint.unknownAtRules": "ignore"
```
*(Also applicable for `scss.lint.unknownAtRules` or `less.lint.unknownAtRules` depending on the file type).*

## Useful Links
- [Discussion on @theme (v4)](https://github.com/tailwindlabs/tailwindcss/discussions/13205)
- [How to fix unknown at-rule](https://tailkits.com/blog/how-to-fix-unknown-at-rule-error-in-tailwind-css/)
- [StackOverflow on @tailwind warning](https://stackoverflow.com/questions/75558543/tailwind-css-vscode-warning-unknown-at-rule-tailwind-error)
- [LinkedIn post on Tailwind IntelliSense](https://www.linkedin.com/posts/krishnaveni-l-60700a248_tailwind-css-intellisense-visual-studio-activity-7382135521168224256-Tf1u)
- [Reddit discussion on Zed Editor/VS Code](https://www.reddit.com/r/ZedEditor/comments/1n0gzrb/how_to_handle_tailwind_unknown_at_rule_warnings/)
