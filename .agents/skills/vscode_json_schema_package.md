---
name: vscode_json_schema_package
description: Fix for the "Problems loading reference https://json.schemastore.org/package" warning in VS Code.
---

# VS Code JSON Schema Warning

## Problem
VS Code displays a warning in `package.json` (or other JSON files):
`Problems loading reference 'https://json.schemastore.org/package'`

This indicates that VS Code failed to download the JSON schema used for auto-completion and validation due to network issues, proxies, or temporary SchemaStore downtime. Your project and code are fine.

## Solutions

### Option 1: Disable Automatic Schema Download
If you are behind a proxy or offline, you can disable schema downloading in VS Code.
Open `settings.json` and add:
```json
"json.schemaDownload.enable": false
```

### Option 2: Check Network / Proxy Settings
Ensure VS Code has proper internet access. If using a proxy, configure `http.proxy` in VS Code settings.

### Option 3: Reload Window
Sometimes simply reloading the VS Code window (`Developer: Reload Window`) fixes temporary network glitches.

## Useful Links
- [Blog on package.json schema error](https://www.cnblogs.com/peaky/p/package-json-severity-warning.html)
- [VS Code Issue: Cannot find schema](https://github.com/microsoft/vscode/issues/138459)
- [StackOverflow: Unable to load schema](https://stackoverflow.com/questions/75558543/vscode-unable-to-load-schema-for-package-json/75596916)
- [StackOverflow general SchemaStore issues](https://stackoverflow.com/questions/49056000/all-of-my-json-files-have-problems-loading-reference-schema-from-schemastore-az)
