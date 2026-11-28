# 16. UX, ACCESSIBILITY & LOCALIZATION FRAMEWORK (UDEEF v3.0)
**Version:** 3.0  
**Classification Standard:** VERIFIED / DOCUMENTED / HYPOTHESIS / BLOCKED  
**Date:** 2026-10-28  
**Context:** Field Usability, Extreme Sunlight Legibility, Tactile Operability, Swahili Localization  

---

## 1. Ergonomic Context & Field Constraints

Agricultural software in Sub-Saharan Africa operates under extreme physical and human constraints that standard enterprise SaaS completely ignores:
1. **Harsh Direct Sunlight:** Up to 100,000 lux ambient sunlight at open-air collection stations in Kilimanjaro, Mbeya, and Kagera. Low-contrast grey-on-white designs become unreadable.
2. **Dust, Moisture & Dirty Hands:** Clerks and farmers touch screens with wet, dust-coated, or calloused fingers. Tap targets below 48dp result in high error rates and physical frustration.
3. **High Ambient Noise:** Diesel tractors, pulping machines, running water, and shouting crowds make quiet audio cues inaudible. Dual sensory feedback (strong haptic vibration + crisp audio chime) is required.
4. **Time Pressure (The 8-Second Barrier):** During peak morning delivery (6:00 AM - 10:00 AM), 200+ farmers queue at a single scale. If intake takes longer than 15 seconds per farmer, clerks abandon the software and return to paper notebooks.

---

## 2. CREOVA Design System Tokens

Kilimo AI adheres strictly to the **CREOVA Design System**:

### 2.1 Color Tokens & Contrast Ratios

```typescript
export const CREOVA_THEME = {
  colors: {
    // Brand & Primary
    primary: '#22d15a',        // Vibrant Kilimo Green (Actions, confirmations, success)
    primaryDark: '#2E6F40',    // Forest Green (Header accents, trusted badges)
    
    // Backgrounds & Surfaces
    background: '#080A08',     // Deep Obsidian Black (OLED battery saving, ultra-high contrast)
    cardBg: '#121612',         // Elevated Slate/Moss Card surface
    cardBorder: '#232923',     // Subtle tactile outline
    
    // Typography
    textPrimary: '#FCFBF7',    // Bone White (Ultra-high contrast on dark surfaces: 15.8:1 ratio)
    textMuted: '#9CA3AF',      // Cool Gray for supporting metadata (4.5:1 ratio)
    
    // Physical Operational Indicators
    tareAmber: '#F59E0B',      // Container tare indicator
    dangerRed: '#EF4444',      // Rejection / Floater warning
    eudrTeal: '#06B6D4',       // EUDR Forest Compliance status
  }
};
```

### 2.2 Typography
- **Headings & Badges:** `InstrumentSerif` (Reflecting agricultural heritage, dignified pride, and craftsmanship).
- **Numbers, Scale Weights, & Body:** `Inter` (Optimized for tabular numbers, high-clarity decimal points, and legibility at small sizes).

---

## 3. Physical Operational UX Rules (The 8-Second Intake Standard)

1. **Rule of Thumb (Fitts's Law):** Every interactive tap target must measure at least **$48 \times 48\text{ dp}$**, with primary action buttons spanning **$\ge 56\text{ dp}$** in height.
2. **1-Tap Container Tare Presets:** Eliminates typing container weights. Four dedicated tactile buttons:
   - `[ Gunny Bag (1.5 kg) ]`
   - `[ Crate (2.0 kg) ]`
   - `[ Bucket (0.5 kg) ]`
   - `[ Custom Tare ]`
3. **Dual Confirmation Sensory Feedback:**
   - On camera barcode lock: Immediate medium haptic pulse (`Haptics.impactAsync(ImpactFeedbackStyle.Medium)`) + high-pitch audio ping.
   - On delivery submission: Dual heavy haptic vibration + success modal with visible transaction ID.
4. **Instant Camera Autofocus with Manual Fallback:** Camera QR scanner opens instantly. If the badge is soiled or torn, a one-tap toggle reveals a high-contrast numeric search pad.

---

## 4. Swahili-First Agricultural Terminology & Localization Dictionary

Kilimo AI is architected with Swahili as its primary operational language, avoiding convoluted literal translations:

| English Term | Standard Kilimo Swahili | Context & Usage Note |
| :--- | :--- | :--- |
| **Gross Weight** | **Uzito Ghafi** | Total scale reading including bag and cherry |
| **Container Tare** | **Uzito wa Chombo (Tare)** | Sisal sack, crate, or bucket tare deduction |
| **Net Weight** | **Uzito Halisi** | Actual payable produce weight ($\text{Gross} - \text{Tare}$) |
| **Delivery Intake** | **Mapokezi ya Mazao** | Clerk intake point at wet mill or warehouse |
| **Advance Payout** | **Malipo ya Awali (Advance)** | First payment credited directly to M-Pesa |
| **Quality Grade** | **Daraja la Ubora** | Grade A1 (Ripe), Grade B (Mixed), Grade C (Mbuni) |
| **Moisture Content** | **Kiwango cha Unyevu** | Measured percentage of moisture |
| **Traceable Lot** | **Kundi la Mauzo Nje (Lot)** | Assembled batch with EUDR polygon proof |
| **Credit Passport** | **Pasi ya Mkopo (Agro-ID)** | Farmer historical reliability credential |
| **Offline Queued** | **Imehifadhiwa Nje ya Mtandao** | Reassures clerk record is safe on device |
| **Sync Complete** | **Imelandishwa Kikamilifu** | Confirms record has reached society server |

---

## 5. Screen Layout & Visual Hierarchy Guidelines

1. **Strict Mobile Container Scope:**
   `maxWidth: 600, alignSelf: 'center'` ensures crisp mobile rendering without awkward desktop stretching on tablets or Android POS units.
2. **High-Visibility Numerical Readouts:**
   Scale weight displays use **32sp to 40sp tabular monospace fonts**, ensuring clerks and farmers can read the weight from 2 meters away across the intake counter.
3. **Zero Decorational Filler:**
   No decorative placeholder graphics or simulated animations. All visual elements serve direct physical operational verification.
