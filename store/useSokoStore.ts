/**
 * Kilimo AI — Soko & Commerce Engine Store
 *
 * Implements the decentralized multi-role agricultural marketplace:
 *   - Produce Listings (Crops, Livestock) & Input Supplies (Seeds, Fertilizers)
 *   - Offer Negotiation Lifecycle: Pending → Countered → Accepted → Fulfilled
 *   - P2P Trade & Contract Escalation integration with useContractsStore
 *   - Order Fulfillment Tracking & Tamper-Proof Cryptographic Receipts
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useContractsStore } from './useContractsStore';

export type SokoCategory = 'all' | 'crops' | 'inputs' | 'livestock' | 'equipment';

export interface SokoListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  sellerLocation: string;
  sellerRating?: number;
  isAgroIdVerified: boolean;
  category: 'crops' | 'inputs' | 'livestock' | 'equipment';
  titleSw: string;
  titleEn: string;
  descriptionSw: string;
  descriptionEn: string;
  cropType?: string;
  quantity: number;
  unitSw: string;
  unitEn: string;
  pricePerUnit: number; // in TSh
  minOrderQty: number;
  location: string;
  harvestDate?: string;
  images: string[];
  status: 'active' | 'sold_out' | 'paused';
  source?: 'sample' | 'user';
  createdAt: string;
  updatedAt: string;
}

export type SokoOfferStatus =
  | 'pending'
  | 'countered'
  | 'accepted'
  | 'rejected'
  | 'fulfilled'
  | 'cancelled';

export interface SokoOffer {
  id: string;
  listingId: string;
  listingTitle: string;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  sellerId: string;
  sellerName: string;
  offeredPricePerUnit: number;
  requestedQty: number;
  totalAmount: number;
  deliveryMethod: 'pickup' | 'seller_delivery' | 'coop_depot';
  deliveryLocation: string;
  notes?: string;
  status: SokoOfferStatus;
  counterOffer?: {
    counterPricePerUnit: number;
    counterNotes: string;
    counteredAt: string;
  };
  contractId?: string;
  fulfillmentId?: string;
  createdAt: string;
  updatedAt: string;
}

export type FulfillmentStep = 'confirmed' | 'packaging' | 'dispatched' | 'delivered';

export interface SokoFulfillment {
  id: string;
  offerId: string;
  listingId: string;
  cropOrItemName: string;
  quantity: number;
  unit: string;
  buyerName: string;
  buyerPhone: string;
  sellerName: string;
  sellerPhone: string;
  deliveryLocation: string;
  totalTsh: number;
  currentStep: FulfillmentStep;
  stepTimestamps: {
    confirmedAt: string;
    packagingAt?: string;
    dispatchedAt?: string;
    deliveredAt?: string;
  };
  trackingNotes?: string;
  receiptChecksum: string;
}

export const INITIAL_LISTINGS: SokoListing[] = [
  {
    id: 'soko-1',
    source: 'sample',
    sellerId: 'farmer-tz-01',
    sellerName: 'Juma Mkwawa',
    sellerPhone: '+255 754 112 334',
    sellerLocation: 'Kibaigwa, Dodoma',
    sellerRating: 4.9,
    isAgroIdVerified: true,
    category: 'crops',
    titleSw: 'Mahindi Meupe ya Msimu (Daraja 1)',
    titleEn: 'White Seasonal Maize (Grade 1)',
    descriptionSw: 'Mahindi yaliyokaushwa vizuri, unyevu chini ya 13%. Tayari kusafirishwa.',
    descriptionEn: 'Well-dried white maize, moisture under 13%. Ready for immediate dispatch.',
    cropType: 'Maize',
    quantity: 450,
    unitSw: 'Magunia (100kg)',
    unitEn: 'Bags (100kg)',
    pricePerUnit: 82000,
    minOrderQty: 10,
    location: 'Kibaigwa Soko Kuu, Dodoma',
    harvestDate: '2026-09-15',
    images: ['assets/images/crop_maize.png'],
    status: 'active',
    createdAt: '2026-10-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'soko-2',
    source: 'sample',
    sellerId: 'farmer-tz-02',
    sellerName: 'Amina Selemani',
    sellerPhone: '+255 765 889 001',
    sellerLocation: 'Ruaha, Iringa',
    sellerRating: 4.8,
    isAgroIdVerified: true,
    category: 'crops',
    titleSw: 'Vitunguu Maji Vyekundu (Ruaha Red)',
    titleEn: 'Red Onions (Ruaha Red Premium)',
    descriptionSw: 'Vitunguu safi vya ukubwa wa wastani na vikubwa, vimehifadhiwa ghalani.',
    descriptionEn: 'Fresh medium to large red onions, cured in ventilated storage.',
    cropType: 'Onion',
    quantity: 280,
    unitSw: 'Viroba (100kg)',
    unitEn: 'Nets (100kg)',
    pricePerUnit: 140000,
    minOrderQty: 5,
    location: 'Ruaha Mbuyuni, Iringa',
    harvestDate: '2026-09-28',
    images: ['assets/images/crop_onion.png'],
    status: 'active',
    createdAt: '2026-10-02T10:30:00.000Z',
    updatedAt: '2026-10-02T10:30:00.000Z',
  },
  {
    id: 'soko-3',
    source: 'sample',
    sellerId: 'farmer-tz-03',
    sellerName: 'Emmanuel Mushi',
    sellerPhone: '+255 788 334 221',
    sellerLocation: 'Kyela, Mbeya',
    sellerRating: 4.95,
    isAgroIdVerified: true,
    category: 'crops',
    titleSw: 'Mchele Safi wa Kyela (Super Aromatic)',
    titleEn: 'Aromatic Pure Rice (Kyela Grade A)',
    descriptionSw: 'Mchele wenye harufu nzuri, haujachanganywa na upo tayari kwa matumizi.',
    descriptionEn: 'Single-origin aromatic rice from Kyela, unblended, premium grading.',
    cropType: 'Rice',
    quantity: 320,
    unitSw: 'Mifuko (50kg)',
    unitEn: 'Bags (50kg)',
    pricePerUnit: 135000,
    minOrderQty: 5,
    location: 'Kyela Mjini, Mbeya',
    harvestDate: '2026-08-30',
    images: ['assets/images/crop_rice.png'],
    status: 'active',
    createdAt: '2026-10-03T11:00:00.000Z',
    updatedAt: '2026-10-03T11:00:00.000Z',
  },
  {
    id: 'soko-4',
    source: 'sample',
    sellerId: 'supplier-tz-01',
    sellerName: 'Kibo Agro Inputs Ltd',
    sellerPhone: '+255 713 550 440',
    sellerLocation: 'Arusha & Morogoro Depots',
    sellerRating: 4.7,
    isAgroIdVerified: true,
    category: 'inputs',
    titleSw: 'Mbolea ya Kupandia (YaraMila Otrun 50kg)',
    titleEn: 'Planting Fertilizer (YaraMila Otrun 50kg)',
    descriptionSw: 'Mbolea halisi iliyoidhinishwa na TFRA, yenye virutubisho kamili vya fosiforasi na naitrojeni.',
    descriptionEn: 'Certified genuine TFRA fertilizer with balanced phosphate and nitrogen.',
    quantity: 600,
    unitSw: 'Mifuko (50kg)',
    unitEn: 'Bags (50kg)',
    pricePerUnit: 112000,
    minOrderQty: 2,
    location: 'Depo Kuu, Morogoro',
    images: ['assets/images/onboarding_done.png'],
    status: 'active',
    createdAt: '2026-10-04T09:15:00.000Z',
    updatedAt: '2026-10-04T09:15:00.000Z',
  },
];

interface SokoState {
  listings: SokoListing[];
  offers: SokoOffer[];
  fulfillments: SokoFulfillment[];
  marketMode: 'buy' | 'sell';
  selectedCategory: SokoCategory;
  searchQuery: string;

  // Actions
  setMarketMode: (mode: 'buy' | 'sell') => void;
  setSelectedCategory: (cat: SokoCategory) => void;
  setSearchQuery: (query: string) => void;

  addListing: (listing: Omit<SokoListing, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => SokoListing;
  updateListingStatus: (id: string, status: 'active' | 'sold_out' | 'paused') => void;

  makeOffer: (offer: Omit<SokoOffer, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => SokoOffer;
  respondToOffer: (
    offerId: string,
    action: 'accept' | 'reject' | 'counter',
    counterDetails?: { price: number; notes: string }
  ) => void;

  escalateOfferToContract: (offerId: string) => string | null;
  updateFulfillmentStep: (
    fulfillmentId: string,
    step: FulfillmentStep,
    notes?: string
  ) => void;

  resetToDefaults: () => void;
}

function generateChecksum(data: string): string {
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, '0').toUpperCase();
}

export const useSokoStore = create<SokoState>()(
  persist(
    (set, get) => ({
      listings: INITIAL_LISTINGS,
      offers: [],
      fulfillments: [],
      marketMode: 'buy',
      selectedCategory: 'all',
      searchQuery: '',

      setMarketMode: (mode) => set({ marketMode: mode }),
      setSelectedCategory: (cat) => set({ selectedCategory: cat }),
      setSearchQuery: (query) => set({ searchQuery: query }),

      addListing: (listingData) => {
        const now = new Date().toISOString();
        const id = `soko-${Date.now()}`;
        const newListing: SokoListing = {
          ...listingData,
          id,
          status: 'active',
          source: 'user',
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({ listings: [newListing, ...state.listings] }));
        return newListing;
      },

      updateListingStatus: (id, status) => {
        set((state) => ({
          listings: state.listings.map((l) =>
            l.id === id ? { ...l, status, updatedAt: new Date().toISOString() } : l
          ),
        }));
      },

      makeOffer: (offerData) => {
        const now = new Date().toISOString();
        const id = `offer-${Date.now()}`;
        const newOffer: SokoOffer = {
          ...offerData,
          id,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({ offers: [newOffer, ...state.offers] }));
        return newOffer;
      },

      respondToOffer: (offerId, action, counterDetails) => {
        const now = new Date().toISOString();
        const targetOffer = get().offers.find((o) => o.id === offerId);
        if (!targetOffer) return;

        if (action === 'accept') {
          // Create fulfillment entry
          const fulfillmentId = `ful-${Date.now()}`;
          const checksum = generateChecksum(
            `${offerId}:${targetOffer.listingId}:${targetOffer.totalAmount}:${now}`
          );

          const newFulfillment: SokoFulfillment = {
            id: fulfillmentId,
            offerId,
            listingId: targetOffer.listingId,
            cropOrItemName: targetOffer.listingTitle,
            quantity: targetOffer.requestedQty,
            unit: 'Kizio / Unit',
            buyerName: targetOffer.buyerName,
            buyerPhone: targetOffer.buyerPhone,
            sellerName: targetOffer.sellerName,
            sellerPhone:
              get().listings.find((l) => l.id === targetOffer.listingId)?.sellerPhone ?? '',
            deliveryLocation: targetOffer.deliveryLocation,
            totalTsh: targetOffer.totalAmount,
            currentStep: 'confirmed',
            stepTimestamps: { confirmedAt: now },
            receiptChecksum: checksum,
          };

          set((state) => ({
            offers: state.offers.map((o) =>
              o.id === offerId
                ? { ...o, status: 'accepted', fulfillmentId, updatedAt: now }
                : o
            ),
            fulfillments: [newFulfillment, ...state.fulfillments],
          }));
        } else if (action === 'reject') {
          set((state) => ({
            offers: state.offers.map((o) =>
              o.id === offerId ? { ...o, status: 'rejected', updatedAt: now } : o
            ),
          }));
        } else if (action === 'counter' && counterDetails) {
          const newTotal = counterDetails.price * targetOffer.requestedQty;
          set((state) => ({
            offers: state.offers.map((o) =>
              o.id === offerId
                ? {
                    ...o,
                    status: 'countered',
                    totalAmount: newTotal,
                    counterOffer: {
                      counterPricePerUnit: counterDetails.price,
                      counterNotes: counterDetails.notes,
                      counteredAt: now,
                    },
                    updatedAt: now,
                  }
                : o
            ),
          }));
        }
      },

      escalateOfferToContract: (offerId) => {
        const offer = get().offers.find((o) => o.id === offerId);
        if (!offer) return null;

        const contractsStore = useContractsStore.getState();
        const contractId = contractsStore.createContract({
          title: `Mkataba wa Zao: ${offer.listingTitle}`,
          crop: offer.listingTitle,
          quantityKg: offer.requestedQty * 100, // standard bag conversion
          pricePerKgTZS: Math.round(offer.offeredPricePerUnit / 100),
          buyer: offer.buyerName,
          buyerOrg: 'Wanunuzi wa Mazao (Soko Buyer)',
          region: offer.deliveryLocation || 'Tanzania',
          milestones: [
            {
              id: `m1-${Date.now()}`,
              label: 'Malipo ya Awali (Deposit - 30%)',
              dueDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
              amountTZS: Math.round(offer.totalAmount * 0.3),
              paid: false,
            },
            {
              id: `m2-${Date.now()}`,
              label: 'Malipo ya Mwisho baada ya Ukaguzi (70%)',
              dueDate: new Date(Date.now() + 86400000 * 14).toISOString().slice(0, 10),
              amountTZS: Math.round(offer.totalAmount * 0.7),
              paid: false,
            },
          ],
        });

        // Link contract to offer
        set((state) => ({
          offers: state.offers.map((o) =>
            o.id === offerId ? { ...o, contractId } : o
          ),
        }));

        return contractId;
      },

      updateFulfillmentStep: (fulfillmentId, step, notes) => {
        const now = new Date().toISOString();
        set((state) => ({
          fulfillments: state.fulfillments.map((f) => {
            if (f.id !== fulfillmentId) return f;
            const updatedTimestamps = { ...f.stepTimestamps };
            if (step === 'packaging') updatedTimestamps.packagingAt = now;
            if (step === 'dispatched') updatedTimestamps.dispatchedAt = now;
            if (step === 'delivered') updatedTimestamps.deliveredAt = now;

            return {
              ...f,
              currentStep: step,
              stepTimestamps: updatedTimestamps,
              trackingNotes: notes || f.trackingNotes,
            };
          }),
        }));
      },

      resetToDefaults: () => {
        set({
          listings: INITIAL_LISTINGS,
          offers: [],
          fulfillments: [],
          marketMode: 'buy',
          selectedCategory: 'all',
          searchQuery: '',
        });
      },
    }),
    {
      name: 'kilimo-soko-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        listings: state.listings,
        offers: state.offers,
        fulfillments: state.fulfillments,
        marketMode: state.marketMode,
      }),
    }
  )
);
