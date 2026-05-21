export function downloadCsv(data: any[], filename: string) {
    if (!data || !data.length) return;

    // Get all unique keys from the first object to use as headers
    const headers = Object.keys(data[0]);

    // Convert data to CSV string
    const csvContent = [
        // Headers row
        headers.join(','),
        ...data.map(row =>
            headers.map(fieldName => {
                let cellData = row[fieldName];

                // Handle null/undefined
                if (cellData === null || cellData === undefined) {
                    cellData = '';
                }
                // Handle objects/arrays (convert to JSON string or extract a value if known structure)
                else if (typeof cellData === 'object') {
                    // special case for date
                    if (cellData instanceof Date) {
                        cellData = cellData.toISOString();
                    } else if (cellData._count) {
                        cellData = JSON.stringify(cellData._count)
                    } else {
                        cellData = JSON.stringify(cellData);
                    }
                }
                // Handle strings (escape quotes and commas)
                else if (typeof cellData === 'string') {
                    // Replace double quotes with two double quotes
                    cellData = cellData.replace(/"/g, '""');
                    // Enclose in quotes if contains comma, newline, or quote
                    if (cellData.search(/("|,|\n)/g) >= 0) {
                        cellData = `"${cellData}"`;
                    }
                }

                return cellData;
            }).join(',')
        )
    ].join('\r\n');

    // Add BOM for Excel UTF-8 display compatibility
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });

    // Create download link
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `${filename}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
