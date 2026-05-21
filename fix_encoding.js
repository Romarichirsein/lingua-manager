const fs = require('fs');
const path = require('path');

const replacements = [
    // Triple-encoded
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â©/g, 'é'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â /g, 'à'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¨/g, 'è'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â´/g, 'ô'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â»/g, 'û'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢/g, 'â'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â®/g, 'î'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¹/g, 'ù'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§/g, 'ç'],
    [/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â‰/g, 'É'],

    // Double-encoded
    [/ÃƒÆ’Ã‚Â©/g, 'é'],
    [/ÃƒÆ’Ã‚Â¨/g, 'è'],
    [/ÃƒÆ’Ã‚Â /g, 'à'],
    [/ÃƒÆ’Ã‚Â‰/g, 'É'],
    [/ÃƒÆ’Ã‚Âª/g, 'ê'],
    [/ÃƒÆ’Ã‚Â§/g, 'ç'],
    [/ÃƒÆ’Ã‚Â´/g, 'ô'],
    [/ÃƒÆ’Ã‚Â»/g, 'û'],
    [/ÃƒÆ’Ã‚Â¢/g, 'â'],
    [/ÃƒÆ’Ã‚Â®/g, 'î'],
    [/ÃƒÆ’Ã‚Â¹/g, 'ù'],
    [/ÃƒÆ’Ã‚Â¯/g, 'ï'],
    [/ÃƒÆ’Ã‚Â«/g, 'ë'],

    // Single-encoded
    [/Ã©/g, 'é'],
    [/Ã¨/g, 'è'],
    [/Ã /g, 'à'],
    [/Ã /g, 'à'],
    [/Ã‰/g, 'É'],
    [/Ãª/g, 'ê'],
    [/Ã§/g, 'ç'],
    [/Ã´/g, 'ô'],
    [/Ã»/g, 'û'],
    [/Ã¢/g, 'â'],
    [/Ã®/g, 'î'],
    [/Ã¹/g, 'ù'],
    [/Ã¯/g, 'ï'],
    [/Ã«/g, 'ë'],
    [/â€”/g, '—'],
    [/âŒ˜/g, '⌘'],
    [/â\x8c\x98/g, '⌘']
];

function processFile(filePath) {
    try {
        let content = fs.readFileSync(filePath, 'utf8');
        let modified = false;

        for (const [regex, replacement] of replacements) {
            if (regex.test(content)) {
                content = content.replace(regex, replacement);
                modified = true;
            }
        }

        if (modified) {
            fs.writeFileSync(filePath, content, 'utf8');
            console.log(`Updated: ${filePath}`);
        }
    } catch (err) {
        console.error(`Error processing ${filePath}: ${err.message}`);
    }
}

function walk(dir) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        const stats = fs.statSync(fullPath);

        if (stats.isDirectory()) {
            if (file !== 'node_modules' && file !== '.next' && file !== '.git' && file !== 'dist') {
                walk(fullPath);
            }
        } else if (stats.isFile() && (file.endsWith('.tsx') || file.endsWith('.ts') || file.endsWith('.js') || file.endsWith('.json'))) {
            if (file !== 'fix_encoding.js') {
                processFile(fullPath);
            }
        }
    }
}

const targetDir = process.argv[2] || '.';
console.log(`Scanning ${targetDir}...`);
walk(targetDir);
console.log('Done.');
