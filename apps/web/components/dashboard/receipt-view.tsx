"use client"

interface ReceiptViewProps {
    enrollment: any
    payment?: any // If null, print the full statement
    schoolInfo: {
        name: string
        address?: string
        phone?: string
        email?: string
        logoUrl?: string
    }
}

export function ReceiptView({ enrollment, payment, schoolInfo }: ReceiptViewProps) {
    const isSinglePayment = !!payment
    const date = payment ? new Date(payment.date) : new Date()

    return (
        <div className="bg-white p-8 max-w-[800px] mx-auto border shadow-sm print:shadow-none print:border-none" id="receipt-content">
            {/* Header */}
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-6 mb-8">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tighter mb-1">{schoolInfo.name}</h1>
                    <p className="text-sm font-bold text-slate-500 uppercase tracking-widest leading-none mb-4">Language School Management System</p>
                    <div className="text-xs text-slate-600 space-y-1">
                        <p>{schoolInfo.address || "Adresse de l'école non renseignée"}</p>
                        <p>Tél: {schoolInfo.phone || "Non renseigné"}</p>
                        <p>Email: {schoolInfo.email || "Non renseigné"}</p>
                    </div>
                </div>
                <div className="text-right">
                    <div className="inline-block bg-slate-900 text-white px-4 py-2 mb-4">
                        <h2 className="text-xl font-bold uppercase tracking-widest">{isSinglePayment ? "REÇU DE PAIEMENT" : "ÉTAT DE COMPTE"}</h2>
                    </div>
                    <p className="text-sm font-bold text-slate-900">N° {payment ? payment.id.slice(-8).toUpperCase() : enrollment.id.slice(-8).toUpperCase()}</p>
                    <p className="text-xs text-slate-500">Date: {date.toLocaleDateString('fr-FR')}</p>
                </div>
            </div>

            {/* Student & Course Info */}
            <div className="grid grid-cols-2 gap-12 mb-10">
                <div>
                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3">Reçu de / Client</h3>
                    <div className="border-l-4 border-indigo-600 pl-4">
                        <p className="text-xl font-black text-slate-900 leading-tight uppercase">{enrollment.student.name}</p>
                        <p className="text-sm text-slate-500 font-medium">Élève • ID: {enrollment.studentId.slice(-6).toUpperCase()}</p>
                        {enrollment.student.phone && <p className="text-sm text-slate-600 font-bold mt-1">{enrollment.student.phone}</p>}
                    </div>
                </div>
                <div>
                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3">Détails de la Formation</h3>
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                        <p className="text-sm font-bold text-slate-900">{enrollment.language} - {enrollment.level}</p>
                        <p className="text-xs text-slate-500 mt-1">Session: {enrollment.session?.name || "N/A"}</p>
                        <p className="text-xs text-slate-500 uppercase font-bold mt-2">ID Inscription: {enrollment.id.slice(-8).toUpperCase()}</p>
                    </div>
                </div>
            </div>

            {/* Table */}
            <table className="w-full mb-10 border-collapse">
                <thead>
                    <tr className="bg-slate-900 text-white text-left uppercase text-[10px] font-black tracking-widest">
                        <th className="p-4">Description</th>
                        <th className="p-4 text-center">Quantité</th>
                        <th className="p-4 text-right">Prix Unitaire</th>
                        <th className="p-4 text-right">Montant</th>
                    </tr>
                </thead>
                <tbody className="text-sm divide-y divide-slate-100">
                    <tr>
                        <td className="p-4 font-bold text-slate-800">
                            {isSinglePayment ? `Versement : ${payment.purpose}` : `Formation ${enrollment.language} ${enrollment.level}`}
                        </td>
                        <td className="p-4 text-center">1</td>
                        <td className="p-4 text-right">{isSinglePayment ? payment.amount.toLocaleString() : enrollment.price.toLocaleString()} F</td>
                        <td className="p-4 text-right font-black text-slate-900">{isSinglePayment ? payment.amount.toLocaleString() : enrollment.price.toLocaleString()} F</td>
                    </tr>
                </tbody>
            </table>

            {/* Summary */}
            <div className="flex justify-end mb-12">
                <div className="w-64 space-y-3">
                    <div className="flex justify-between text-sm py-2 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Prix Total Cours</span>
                        <span className="font-bold text-slate-900">{enrollment.price.toLocaleString()} F</span>
                    </div>
                    {isSinglePayment && (
                        <div className="flex justify-between text-sm py-2 border-b border-slate-100">
                            <span className="text-slate-500 font-medium">Ancien Cumul Versé</span>
                            <span className="font-bold text-slate-900">{(enrollment.totalPaid - payment.amount).toLocaleString()} F</span>
                        </div>
                    )}
                    <div className="flex justify-between items-center py-4 bg-slate-900 text-white px-4">
                        <span className="text-[10px] font-black uppercase tracking-widest">
                            {isSinglePayment ? "Montant réglé ce jour" : "Total déjà réglé"}
                        </span>
                        <span className="text-xl font-black">
                            {isSinglePayment ? payment.amount.toLocaleString() : enrollment.totalPaid.toLocaleString()} F
                        </span>
                    </div>
                    <div className="flex justify-between text-base pt-3">
                        <span className="text-slate-900 font-black uppercase text-xs tracking-widest">Reste à payer</span>
                        <span className="font-black text-red-600">{enrollment.balance.toLocaleString()} F</span>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className="grid grid-cols-2 gap-20 pt-10 border-t-2 border-slate-900">
                <div className="text-center">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-16">Signature de l'Établissement</p>
                    <div className="w-48 h-px bg-slate-300 mx-auto"></div>
                </div>
                <div className="text-center">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-16">Signature de l'Élève</p>
                    <div className="w-48 h-px bg-slate-300 mx-auto"></div>
                </div>
            </div>

            <div className="mt-12 pt-6 border-t border-slate-100 text-[10px] text-center text-slate-400 font-bold uppercase tracking-widest">
                Merci pour votre confiance. Document généré automatiquement par LinguaManager.
            </div>
            
            <style jsx global>{`
                @media print {
                    body * {
                        visibility: hidden;
                    }
                    #receipt-content, #receipt-content * {
                        visibility: visible;
                    }
                    #receipt-content {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                    }
                }
            `}</style>
        </div>
    )
}
