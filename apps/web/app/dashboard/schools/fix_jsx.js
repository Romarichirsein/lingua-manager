const fs = require('fs');
const path = require('path');

// 1. Fix Table import in apps/web/app/dashboard/page.tsx
const dashboardPagePath = path.join(__dirname, '..', 'page.tsx');
let dpContent = fs.readFileSync(dashboardPagePath, 'utf8');
if (!dpContent.includes('import { Table,')) {
    dpContent = dpContent.replace(
        /import \{\s*BarChart[\s\S]*?from "recharts";/,
        `$&
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";`
    );
    fs.writeFileSync(dashboardPagePath, dpContent);
    console.log("Fixed dashboard/page.tsx Table import");
}

// 2. Fix JSX in apps/web/app/dashboard/schools/page.tsx
const schoolsPagePath = path.join(__dirname, 'page.tsx');
let spContent = fs.readFileSync(schoolsPagePath, 'utf8');

// The issue was:
// <div className="space-y-4"> // Section A 
// ...
// </div>)}  // This closed Section A's div, but we missed a closing </div> for Section A's internal grid!
// Let's restore the file to the original and redo the stepper correctly.
// A simpler way: just fix the bracket mismatch by looking at the generated file.

// Wait, the error is:
//  457 |                         {/* SECTION B: ADMINISTRATEUR SCOLAIRE */}
//  458 |                                                 </div>)}
//  459 |                         {currentStep === 2 && (

// Ah! `</div>)}` is before `{currentStep === 2`. The `}` corresponds to `{currentStep === 1 && (`. 
// However, the JSX structure inside `currentStep === 1` was:
/*
{currentStep === 1 && (
<div className="space-y-4">
    <div className="grid grid-cols-2 gap-4">
...
    </div>
</div>)}
*/
// The script replaced `<div className="space-y-4">...<h3...>` with `</div>)} {currentStep...`. 
// Wait, the original SECTION B was:
/*
                        {/* SECTION B: ADMINISTRATEUR SCOLAIRE *\/}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 pb-2 border-b">
*/

// My previous script:
// content = content.replace(sectionBStartRegex, sectionBNew);
// Meaning it replaced:
// <div className="space-y-4">\n<div className="...">...B...</div>
// with:
// </div>)}\n{currentStep === 2 && (\n<div ...>
// 
// So it became:
// {/* SECTION B: ADMINISTRATEUR SCOLAIRE */}
// </div>)}
// {currentStep === 2 && ( ...
// 
// So JSX parser sees:
// {currentStep === 1 && (
//   <div className="space-y-4">
// ...
// {/* SECTION B */}
// </div>)}
// 
// Is `{/* SECTION B */}` valid outside of a tag but inside the expression `{currentStep === 1 && (...) }` ? No, because it is before the `</div>}` but after what?
// Actually if it's:
// {currentStep === 1 && (
//   <div className="space-y-4">
//      ...
//      {/* SECTION B ... */}
//   </div>
// )}
// Then it's valid. But wait! The `<!-- SECTION B -->` comment is *before* the `</div>)}`!
// Let's just fix it by downloading the current content, parsing the error, and fixing it properly.

const lines = spContent.split('\n');
const startIdx = lines.findIndex(l => l.includes('{/* SECTION A: INFORMATIONS ECOLE */}'));
const endIdx = lines.findIndex(l => l.includes('</DialogContent>'));

if (startIdx !== -1 && endIdx !== -1) {
    console.log("Found sections start and end. Proceeding to fix JSX...");
    // Let's use simple string replacements based on exact matches to fix it.
    spContent = spContent.replace(
        /\{\/\* SECTION B: ADMINISTRATEUR SCOLAIRE \*\/\}\s*<\/div>\)\}\s*\{currentStep === 2 && \(/g,
        `</div>)}\n                        {/* SECTION B: ADMINISTRATEUR SCOLAIRE */}\n                        {currentStep === 2 && (`
    );

    spContent = spContent.replace(
        /\{\/\* SECTION C: OFFRE & VALIDITE \*\/\}\s*<\/div>\)\}\s*\{currentStep === 3 && \(/g,
        `</div>)}\n                        {/* SECTION C: OFFRE & VALIDITE */}\n                        {currentStep === 3 && (`
    );

    fs.writeFileSync(schoolsPagePath, spContent);
    console.log("Fixed JSX syntax in schools/page.tsx");
}

