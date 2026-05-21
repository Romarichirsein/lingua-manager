'use client';

import { useState, useEffect } from 'react';
import api, { getApiErrorMessage } from '@/lib/api';
import { Bell, BellDot, Check, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface Notification {
    id: string;
    title: string;
    message: string;
    type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
    isRead: boolean;
    createdAt: string;
}

export function NotificationsDropdown() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchNotifications = async () => {
        try {
            const res = await api.get('/notifications');
            // Safe unwrap: ensure we have an array even if the API or interceptors return something else
            const data = Array.isArray(res.data) ? res.data : [];
            setNotifications(data);
        } catch (error) {
            console.warn('Failed to fetch notifications', {
                message: getApiErrorMessage(error, 'Impossible de charger les notifications.'),
            });
            setNotifications([]);
        }
    };

    const markAsRead = async (id: string) => {
        try {
            await api.patch(`/notifications/${id}/read`);
            setNotifications(prev => (Array.isArray(prev) ? prev : []).map(n => n.id === id ? { ...n, isRead: true } : n));
        } catch (error) {
            console.warn('Failed to mark notification as read', {
                message: getApiErrorMessage(error, 'Impossible de marquer la notification comme lue.'),
            });
        }
    };

    const deleteNotification = async (id: string) => {
        try {
            await api.delete(`/notifications/${id}`);
            setNotifications(prev => (Array.isArray(prev) ? prev : []).filter(n => n.id !== id));
        } catch (error) {
            console.warn('Failed to delete notification', {
                message: getApiErrorMessage(error, 'Impossible de supprimer la notification.'),
            });
        }
    };

    useEffect(() => {
        fetchNotifications();
        // Set up polling or eventually use WebSockets/SSE
        const interval = setInterval(fetchNotifications, 30000);
        return () => clearInterval(interval);
    }, []);

    // Safe reference to notifications array
    const safeNotifications = Array.isArray(notifications) ? notifications : [];
    const unreadCount = safeNotifications.filter(n => !n.isRead).length;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative h-9 w-9">
                    {unreadCount > 0 ? (
                        <>
                            <BellDot className="h-5 w-5 text-primary" />
                            <span className="absolute top-1 right-1 h-3 w-3 bg-red-500 border-2 border-background rounded-full" />
                        </>
                    ) : (
                        <Bell className="h-5 w-5" />
                    )}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between p-4 border-b text-sm font-semibold">
                    <span>Notifications</span>
                    {unreadCount > 0 && (
                        <span className="text-[10px] bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full font-medium">
                            {unreadCount} nouvelles
                        </span>
                    )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                    {safeNotifications.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full p-10 opacity-50">
                            <Bell className="h-8 w-8 mb-2" />
                            <p className="text-xs">Pas de notifications</p>
                        </div>
                    ) : (
                        <div className="flex flex-col">
                            {safeNotifications.map((notification) => (
                                <div
                                    key={notification.id}
                                    className={`p-4 border-b last:border-0 hover:bg-muted/50 transition-colors ${!notification.isRead ? 'bg-primary/5' : ''}`}
                                >
                                    <div className="flex justify-between gap-2 mb-1">
                                        <h5 className={`text-xs font-semibold ${!notification.isRead ? 'text-primary' : ''}`}>
                                            {notification.title}
                                        </h5>
                                        <div className="flex gap-1">
                                            {!notification.isRead && (
                                                <button
                                                    onClick={() => markAsRead(notification.id)}
                                                    className="h-4 w-4 text-muted-foreground hover:text-primary"
                                                >
                                                    <Check className="h-3 w-3" />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => deleteNotification(notification.id)}
                                                className="h-4 w-4 text-muted-foreground hover:text-destructive"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground mb-1 line-clamp-2">
                                        {notification.message}
                                    </p>
                                    <span className="text-[10px] text-muted-foreground/60">
                                        {new Date(notification.createdAt).toLocaleDateString()}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                {safeNotifications.length > 0 && (
                    <div className="p-2 border-t">
                        <Button variant="ghost" className="w-full text-xs h-8" size="sm">
                            Voir toutes les notifications
                        </Button>
                    </div>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
