"use client"

import { MessageSquare, Mail, MoreVertical } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { 
    generateWhatsAppLink, 
    generateEmailLink, 
    REMINDER_TEMPLATES 
} from "@/lib/communication-utils"

interface ReminderActionsProps {
    studentName: string
    phone?: string
    email?: string
    balance: number
    course: string
    schoolName?: string
    variant?: "default" | "outline" | "ghost" | "link"
    size?: "default" | "sm" | "lg" | "icon"
    showLabel?: boolean
    className?: string
}

export function ReminderActions({
    studentName,
    phone,
    email,
    balance,
    course,
    schoolName = "LinguaManager",
    variant = "default",
    size = "default",
    showLabel = true,
    className
}: ReminderActionsProps) {
    
    const handleWhatsAppSoft = () => {
        if (!phone) return
        const link = generateWhatsAppLink(phone, REMINDER_TEMPLATES.WHATSAPP_SOFT(studentName, balance, course))
        window.open(link, "_blank")
    }

    const handleWhatsAppUrgent = () => {
        if (!phone) return
        const link = generateWhatsAppLink(phone, REMINDER_TEMPLATES.WHATSAPP_URGENT(studentName, balance, course))
        window.open(link, "_blank")
    }

    const handleEmail = () => {
        if (!email) return
        const link = generateEmailLink(
            email, 
            REMINDER_TEMPLATES.EMAIL_SUBJECT(course), 
            REMINDER_TEMPLATES.EMAIL_BODY(studentName, balance, course, schoolName)
        )
        window.location.href = link
    }

    if (!phone && !email) return null

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant={variant} size={size} className={className}>
                    <MoreVertical size={16} className={showLabel ? "mr-1" : ""} />
                    {showLabel && <span>Relancer</span>}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Canal de relance</DropdownMenuLabel>
                <DropdownMenuSeparator />
                
                {phone && (
                    <>
                        <DropdownMenuItem onClick={handleWhatsAppSoft} className="gap-2 cursor-pointer">
                            <MessageSquare className="h-4 w-4 text-emerald-500" />
                            <span>WhatsApp (Amical)</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleWhatsAppUrgent} className="gap-2 cursor-pointer">
                            <MessageSquare className="h-4 w-4 text-amber-500" />
                            <span>WhatsApp (Urgent)</span>
                        </DropdownMenuItem>
                    </>
                )}

                {email && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={handleEmail} className="gap-2 cursor-pointer">
                            <Mail className="h-4 w-4 text-blue-500" />
                            <span>Email formel</span>
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
