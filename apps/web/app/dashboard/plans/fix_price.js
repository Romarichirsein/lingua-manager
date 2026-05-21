const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'page.tsx');
let content = fs.readFileSync(filePath, 'utf-8');

content = content.replace("setFormPrice(plan.price);", "setFormPrice(plan.priceMonth || 0);");
content = content.replace("setFormIsActive(plan.isActive !== false);", ""); // remove if accidentally added
content = content.replace("setFormFeatures(getFeatures(plan));", "setFormFeatures(getFeatures(plan));\n        setFormIsActive(plan.isActive !== false);");

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Fixed plan.price to plan.priceMonth');
