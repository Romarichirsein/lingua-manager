import { create } from 'zustand';
import api, { getApiErrorMessage } from '@/lib/api';

interface EffectiveFeature {
    key: string;
    enabledByPlan: boolean;
    overrideValue: boolean | null;
    effectiveValue: boolean;
    source: 'plan' | 'override';
}

interface FeaturesState {
    features: Record<string, EffectiveFeature>;
    loading: boolean;
    error: string | null;
    lastFetched: number | null;
    fetchFeatures: (schoolId: string) => Promise<void>;
    hasFeature: (key: string) => boolean;
}

export const useFeatures = create<FeaturesState>()((set, get) => ({
    features: {},
    loading: false,
    error: null,
    lastFetched: null,
    fetchFeatures: async (schoolId: string) => {
        if (!schoolId) {
            set({ features: {}, loading: false, error: 'schoolId manquant' });
            return;
        }

        // Only fetch if not fetched in the last 5 minutes
        const now = Date.now();
        const lastFetched = get().lastFetched;
        if (lastFetched && now - lastFetched < 5 * 60 * 1000) {
            return;
        }

        set({ loading: true, error: null });
        try {
            const response = await api.get(`/schools/${schoolId}/features`);
            set({
                features: response.data,
                loading: false,
                lastFetched: now
            });
        } catch (error: any) {
            console.warn('Failed to fetch features:', {
                message: getApiErrorMessage(error, 'Impossible de charger les fonctionnalites du plan.'),
                schoolId,
            });
            set({
                error: getApiErrorMessage(error, 'Impossible de charger les fonctionnalites du plan.'),
                loading: false
            });
        }
    },
    hasFeature: (key: string) => {
        const feature = get().features[key];
        return feature ? feature.effectiveValue : false;
    }
}));
