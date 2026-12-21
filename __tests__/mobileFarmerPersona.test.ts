jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import { useKilimoStore, FarmerPersona } from '../store/useKilimoStore';
import {
  FARMER_PERSONAS,
  PERSONA_QUICK_ACTIONS,
  TARE_PRESET_ITEMS,
  getPersonaMeta,
  getPersonaQuickActions,
} from '../constants/farmerPersona';
import { COLORS } from '../constants/colors';

describe('RillField — Mobile Farmer Persona & Adaptive Experience', () => {
  beforeEach(() => {
    useKilimoStore.setState({
      farmerPersona: 'smallholder',
      language: 'sw',
    });
  });

  describe('Store Farmer Persona State & Switching', () => {
    it('defaults to smallholder persona on clean install', () => {
      const { farmerPersona } = useKilimoStore.getState();
      expect(farmerPersona).toBe('smallholder');
    });

    it('switches persona smoothly to commercial estate', () => {
      const { setFarmerPersona } = useKilimoStore.getState();
      setFarmerPersona('commercial');
      expect(useKilimoStore.getState().farmerPersona).toBe('commercial');
    });

    it('switches persona smoothly to cooperative clerk', () => {
      const { setFarmerPersona } = useKilimoStore.getState();
      setFarmerPersona('cooperative_clerk');
      expect(useKilimoStore.getState().farmerPersona).toBe('cooperative_clerk');
    });

    it('resets back to smallholder when onboarding is reset', () => {
      const { setFarmerPersona, resetOnboarding } = useKilimoStore.getState();
      setFarmerPersona('commercial');
      expect(useKilimoStore.getState().farmerPersona).toBe('commercial');

      resetOnboarding();
      expect(useKilimoStore.getState().farmerPersona).toBe('smallholder');
      expect(useKilimoStore.getState().onboardingComplete).toBe(false);
    });
  });

  describe('Persona Metadata & Swahili/English Localization', () => {
    const personas: FarmerPersona[] = ['smallholder', 'commercial', 'cooperative_clerk'];

    it('contains metadata definitions for all 3 farmer personas', () => {
      personas.forEach((p) => {
        expect(FARMER_PERSONAS[p]).toBeDefined();
        expect(FARMER_PERSONAS[p].id).toBe(p);
        expect(FARMER_PERSONAS[p].primaryColor).toBeDefined();
        expect(FARMER_PERSONAS[p].acresRange).toBeDefined();
      });
    });

    it('returns Swahili localized metadata by default', () => {
      const smallholderSw = getPersonaMeta('smallholder', 'sw');
      expect(smallholderSw.title).toBe('Mkulima Mdogo');
      expect(smallholderSw.shortLabel).toBe('Mkulima Mdogo');
      expect(smallholderSw.heroBadge).toContain('MKULIMA MDOGO');
      expect(smallholderSw.tagline).toContain('Daktari wa sauti');

      const commercialSw = getPersonaMeta('commercial', 'sw');
      expect(commercialSw.title).toBe('Mkulima Mkuu');
      expect(commercialSw.shortLabel).toBe('Mkulima Mkuu');
      expect(commercialSw.heroBadge).toContain('MKULIMA MKUU');

      const clerkSw = getPersonaMeta('cooperative_clerk', 'sw');
      expect(clerkSw.title).toBe('Afisa Ushirika');
      expect(clerkSw.shortLabel).toBe('Afisa Ushirika');
      expect(clerkSw.heroBadge).toContain('AFISA USHIRIKA');
    });

    it('returns English localized metadata when requested', () => {
      const smallholderEn = getPersonaMeta('smallholder', 'en');
      expect(smallholderEn.title).toBe('Smallholder Grower');
      expect(smallholderEn.shortLabel).toBe('Smallholder');
      expect(smallholderEn.heroBadge).toContain('SMALLHOLDER');

      const commercialEn = getPersonaMeta('commercial', 'en');
      expect(commercialEn.title).toBe('Commercial Estate');
      expect(commercialEn.shortLabel).toBe('Commercial');
      expect(commercialEn.heroBadge).toContain('COMMERCIAL ESTATE');

      const clerkEn = getPersonaMeta('cooperative_clerk', 'en');
      expect(clerkEn.title).toBe('Co-op Field Clerk');
      expect(clerkEn.shortLabel).toBe('Co-op Clerk');
      expect(clerkEn.heroBadge).toContain('CO-OP FIELD CLERK');
    });
  });

  describe('Persona-Tailored Quick Actions', () => {
    it('adapts quick actions for smallholder persona (Voice Doctor, Camera Scan, Soko, Weather, RillBadge)', () => {
      const actionsSw = getPersonaQuickActions('smallholder', 'sw');
      expect(actionsSw.length).toBeGreaterThanOrEqual(5);

      const actionIds = actionsSw.map((a) => a.id);
      expect(actionIds).toContain('ai-voice');
      expect(actionIds).toContain('scan');
      expect(actionIds).toContain('market');
      expect(actionIds).toContain('forecast');
      expect(actionIds).toContain('agro-id');

      // Verify specific smallholder routes
      const voiceAction = actionsSw.find((a) => a.id === 'ai-voice');
      expect(voiceAction?.route).toBe('/ai-voice');
      expect(voiceAction?.label).toBe('Daktari Sauti');
      expect(voiceAction?.badge).toBe('AI');

      const scanAction = actionsSw.find((a) => a.id === 'scan');
      expect(scanAction?.route).toBe('/scan');
      expect(scanAction?.label).toBe('Piga Picha');

      const marketAction = actionsSw.find((a) => a.id === 'market');
      expect(marketAction?.route).toBe('/market');
      expect(marketAction?.label).toBe('Uza Sokoni');

      // English localization check
      const actionsEn = getPersonaQuickActions('smallholder', 'en');
      const voiceActionEn = actionsEn.find((a) => a.id === 'ai-voice');
      expect(voiceActionEn?.label).toBe('Voice Doctor');
      expect(voiceActionEn?.desc).toContain('Voice Doctor');
    });

    it('adapts quick actions for commercial estate persona (Field Mapping, Contracts, Bulk Inputs, IoT, Farm Twin)', () => {
      const actionsSw = getPersonaQuickActions('commercial', 'sw');
      const actionIds = actionsSw.map((a) => a.id);

      expect(actionIds).toContain('fields');
      expect(actionIds).toContain('contracts');
      expect(actionIds).toContain('input-supply');
      expect(actionIds).toContain('irrigation-pilot');
      expect(actionIds).toContain('farm-twin');

      const fieldsAction = actionsSw.find((a) => a.id === 'fields');
      expect(fieldsAction?.route).toBe('/fields');
      expect(fieldsAction?.label).toBe('Mashamba Yote');
      expect(fieldsAction?.badge).toBe('FLEET');

      const contractsAction = actionsSw.find((a) => a.id === 'contracts');
      expect(contractsAction?.route).toBe('/contracts');
      expect(contractsAction?.label).toBe('Mikataba');

      const inputsAction = actionsSw.find((a) => a.id === 'input-supply');
      expect(inputsAction?.route).toBe('/input-supply');
      expect(inputsAction?.label).toBe('Pembejeo Jumla');

      const twinAction = actionsSw.find((a) => a.id === 'farm-twin');
      expect(twinAction?.route).toBe('/farm-twin');
      expect(twinAction?.badge).toBe('3D');

      // English localization check
      const actionsEn = getPersonaQuickActions('commercial', 'en');
      const fieldsEn = actionsEn.find((a) => a.id === 'fields');
      expect(fieldsEn?.label).toBe('Field Mapping');
      const inputsEn = actionsEn.find((a) => a.id === 'input-supply');
      expect(inputsEn?.label).toBe('Bulk Inputs');
    });

    it('adapts quick actions for cooperative clerk (8-Sec Fast-Intake, Tare Presets, Member Registry, Enterprise SaaS)', () => {
      const actionsSw = getPersonaQuickActions('cooperative_clerk', 'sw');
      const actionIds = actionsSw.map((a) => a.id);

      expect(actionIds).toContain('fast-intake');
      expect(actionIds).toContain('tare-presets');
      expect(actionIds).toContain('member-registry');
      expect(actionIds).toContain('enterprise-saas');
      expect(actionIds).toContain('offline-queue');

      const intakeAction = actionsSw.find((a) => a.id === 'fast-intake');
      expect(intakeAction?.route).toBe('/enterprise/fast-intake');
      expect(intakeAction?.label).toBe('Mizani Sek 8');
      expect(intakeAction?.badge).toBe('FAST');

      const tareAction = actionsSw.find((a) => a.id === 'tare-presets');
      expect(tareAction?.route).toBe('/enterprise/fast-intake');
      expect(tareAction?.label).toBe('Vipimo Tare');

      const saasAction = actionsSw.find((a) => a.id === 'enterprise-saas');
      expect(saasAction?.route).toBe('/enterprise');
      expect(saasAction?.badge).toBe('ERP');

      // English localization check
      const actionsEn = getPersonaQuickActions('cooperative_clerk', 'en');
      const intakeEn = actionsEn.find((a) => a.id === 'fast-intake');
      expect(intakeEn?.label).toBe('8-Sec Intake');
      const saasEn = actionsEn.find((a) => a.id === 'enterprise-saas');
      expect(saasEn?.label).toBe('Enterprise SaaS');
    });
  });

  describe('Cooperative Tare Presets Verification', () => {
    it('defines standard physical tare containers for rapid deduction', () => {
      expect(TARE_PRESET_ITEMS).toHaveLength(3);

      const gunny = TARE_PRESET_ITEMS.find((t) => t.id === 'gunny');
      expect(gunny).toBeDefined();
      expect(gunny?.weightKg).toBe(1.5);
      expect(gunny?.nameSw).toBe('Gunia la Katani');

      const crate = TARE_PRESET_ITEMS.find((t) => t.id === 'crate');
      expect(crate).toBeDefined();
      expect(crate?.weightKg).toBe(2.0);
      expect(crate?.nameSw).toBe('Tenga la Plastiki');

      const bucket = TARE_PRESET_ITEMS.find((t) => t.id === 'bucket');
      expect(bucket).toBeDefined();
      expect(bucket?.weightKg).toBe(0.5);
      expect(bucket?.nameSw).toBe('Ndoo ya Lita 20');
    });
  });

  describe('Touch Ergonomics & High Sunlight Contrast Standards', () => {
    it('ensures each persona defines primary and accent colors for outdoor visibility', () => {
      const smallholder = FARMER_PERSONAS.smallholder;
      expect(smallholder.primaryColor).toBe(COLORS.brandPrimary);

      const commercial = FARMER_PERSONAS.commercial;
      expect(commercial.primaryColor).toBe(COLORS.teal[600]);

      const clerk = FARMER_PERSONAS.cooperative_clerk;
      expect(clerk.primaryColor).toBe(COLORS.sky[600]);
    });

    it('ensures all persona quick actions have valid routes and color definitions', () => {
      const allPersonas: FarmerPersona[] = ['smallholder', 'commercial', 'cooperative_clerk'];

      allPersonas.forEach((p) => {
        const actions = PERSONA_QUICK_ACTIONS[p];
        actions.forEach((act) => {
          expect(act.route).toMatch(/^\/[a-zA-Z0-9_/-]+$/);
          expect(act.color).toBeDefined();
          expect(act.labelSw.length).toBeGreaterThan(0);
          expect(act.labelEn.length).toBeGreaterThan(0);
        });
      });
    });
  });
});
