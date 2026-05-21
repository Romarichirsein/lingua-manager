import api from "./api";

export const downloadPdf = async (url: string, filename: string) => {
    try {
        const response = await api.get(url, {
            responseType: "blob",
        });

        const blob = new Blob([response.data], { type: "application/pdf" });
        const link = document.createElement("a");
        link.href = window.URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        window.URL.revokeObjectURL(link.href);
    } catch (error) {
        console.error("Erreur lors du telechargement du PDF:", error);
        throw error;
    }
};

export const openPdfInNewTab = async (url: string) => {
    try {
        const response = await api.get(url, {
            responseType: "blob",
        });

        const blob = new Blob([response.data], { type: "application/pdf" });
        const objectUrl = window.URL.createObjectURL(blob);
        window.open(objectUrl, "_blank", "noopener,noreferrer");
        setTimeout(() => window.URL.revokeObjectURL(objectUrl), 60000);
    } catch (error) {
        console.error("Erreur lors de l'ouverture du PDF:", error);
        throw error;
    }
};
