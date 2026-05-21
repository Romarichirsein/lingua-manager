/**
 * Utilitaires pour la communication avec les étudiants (WhatsApp, Email)
 */

/**
 * Nettoie et formate un numéro de téléphone pour WhatsApp
 * @param phone Numéro de téléphone brut
 * @returns Numéro formaté (ex: 2376xxxxxxxx)
 */
export function formatPhoneForWhatsApp(phone: string): string {
    // Supprimer tout ce qui n'est pas un chiffre
    let cleaned = phone.replace(/\D/g, "");
    
    // Si le numéro commence par 0, on suppose un numéro local (Cameroun par défaut si pas de code pays)
    // On ajoute le code pays 237 si nécessaire
    if (cleaned.length === 9 && cleaned.startsWith("6")) {
        cleaned = "237" + cleaned;
    } else if (cleaned.length === 8) {
        // Cas possible pour certains formats
        cleaned = "237" + cleaned;
    }
    
    return cleaned;
}

/**
 * Génère un lien WhatsApp (wa.me)
 */
export function generateWhatsAppLink(phone: string, message: string): string {
    const formattedPhone = formatPhoneForWhatsApp(phone);
    const encodedMessage = encodeURIComponent(message);
    return `https://wa.me/${formattedPhone}?text=${encodedMessage}`;
}

/**
 * Génère un lien Email (mailto:)
 */
export function generateEmailLink(email: string, subject: string, body: string): string {
    const encodedSubject = encodeURIComponent(subject);
    const encodedBody = encodeURIComponent(body);
    return `mailto:${email}?subject=${encodedSubject}&body=${encodedBody}`;
}

/**
 * Modèles de messages pour les relances
 */
export const REMINDER_TEMPLATES = {
    WHATSAPP_SOFT: (name: string, balance: number, course: string) => 
        `Bonjour ${name}, nous vous contactons de la part de l'école LinguaManager. Un petit rappel concernant votre inscription en ${course}. Il reste un solde de ${balance.toLocaleString()} F à régler. Merci de votre confiance !`,
    
    WHATSAPP_URGENT: (name: string, balance: number, course: string) => 
        `URGENT - Bonjour ${name}, nous constatons que votre solde de ${balance.toLocaleString()} F pour le cours de ${course} est toujours en attente. Merci de passer à l'administration dès que possible pour régulariser votre situation.`,
        
    EMAIL_SUBJECT: (course: string) => `Relance de paiement - Inscription ${course}`,
    
    EMAIL_BODY: (name: string, balance: number, course: string, schoolName: string) => 
        `Bonjour ${name},\n\nNous espérons que vous appréciez vos cours de ${course}.\n\nCe message est un rappel concernant le solde restant de votre inscription, qui s'élève à ${balance.toLocaleString()} F.\n\nNous vous prions de bien vouloir régulariser cette situation auprès de notre administration dans les plus brefs délais.\n\nCordialement,\n\nL'équipe ${schoolName}`,
};
