/**
 * Unit tests for Agronomic RAG Knowledge Base seeding, schema validation,
 * and dry-run execution.
 */

import { KNOWLEDGE_ITEMS, seed } from '../scripts/seed-knowledge';

describe('Agronomic RAG Knowledge Base Corpus', () => {
  test('contains complete East African crop and agronomy entries', () => {
    expect(KNOWLEDGE_ITEMS.length).toBeGreaterThanOrEqual(8);

    const categories = KNOWLEDGE_ITEMS.map((item) => item.category);
    expect(categories).toContain('coffee_disease');
    expect(categories).toContain('coffee_quality');
    expect(categories).toContain('pest');
    expect(categories).toContain('irrigation');
    expect(categories).toContain('soil_health');
  });

  test('each knowledge item has valid non-empty title, content, and tags', () => {
    KNOWLEDGE_ITEMS.forEach((item) => {
      expect(item.title.trim().length).toBeGreaterThan(5);
      expect(item.content.trim().length).toBeGreaterThan(50);
      expect(item.tags.length).toBeGreaterThan(0);
      expect(item.category.trim().length).toBeGreaterThan(0);
    });
  });

  test('coffee entries contain critical Kenyan and Tanzanian guidelines', () => {
    const coffeeItems = KNOWLEDGE_ITEMS.filter(
      (item) => item.tags.includes('coffee') || item.tags.includes('kahawa')
    );
    expect(coffeeItems.length).toBeGreaterThanOrEqual(3);

    const fullCoffeeText = coffeeItems.map((c) => `${c.title} ${c.content}`).join(' ');
    expect(fullCoffeeText).toContain('CBD');
    expect(fullCoffeeText).toContain('Grade');
    expect(fullCoffeeText).toContain('Ruiru 11');
  });

  test('runs dry-run seeding validation without requiring external network API calls', async () => {
    const result = await seed(true);
    expect(result.dryRun).toBe(true);
    expect(result.seededCount).toBe(KNOWLEDGE_ITEMS.length);
  });
});
