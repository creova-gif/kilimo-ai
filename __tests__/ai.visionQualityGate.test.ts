import fs from 'fs';
import path from 'path';
import { validateVisionModelOutput } from '../supabase/functions/_shared/aiPolicy';

const validDiagnosis = {
  crop: 'Mahindi',
  disease: 'Hakuna ugonjwa',
  severity: 'low',
  confidence: 'high',
  imageQuality: 'good',
  consultExpert: false,
  actions: ['Endelea kufuatilia zao.'],
};

describe('crop-diagnosis structured output gate', () => {
  it('does not let a diagnosis invoke task, reminder, or SMS tools automatically', () => {
    const scanSource = fs.readFileSync(path.join(__dirname, '..', 'app', 'scan.tsx'), 'utf8');
    const offlineSource = fs.readFileSync(path.join(__dirname, '..', 'lib', 'offline.ts'), 'utf8');

    // Scope the offline-queue check to the scan_result branch only — a
    // crop diagnosis must never auto-invoke SMS/task tools. Other queue
    // types (e.g. intake_receipt_notification) legitimately send SMS.
    const scanStart = offlineSource.indexOf("item.type === 'scan_result'");
    const scanRest = offlineSource.slice(scanStart);
    const scanBranch = scanRest.slice(0, scanRest.search(/\} else if \(item\.type|\} else \{/));

    expect(scanSource).not.toContain('fireCriticalSideEffects');
    expect(scanSource).not.toContain('sendSms(');
    expect(scanSource).not.toContain('createTask(');
    expect(scanSource).not.toContain('scheduleReminder(');
    expect(scanBranch).not.toContain('sendSms(');
    expect(scanSource).not.toMatch(/quantum analysis|spectral bio-markers|pathogen database/i);
  });

  it('wires validation into the server vision response before trace attachment', () => {
    const proxySource = fs.readFileSync(
      path.join(__dirname, '..', 'supabase', 'functions', 'openai-proxy', 'index.ts'),
      'utf8'
    );

    expect(proxySource).toContain('validateVisionModelOutput(');
    expect(proxySource).toContain("{ error: 'invalid_model_output' }");
    expect(proxySource).toContain('qualityGate: validation.qualityGate');
    expect(proxySource).toContain('withAITrace(action, await vision(');
  });

  it('allows a complete low-risk diagnosis and strips unregistered fields', () => {
    const result = validateVisionModelOutput(
      JSON.stringify({ ...validDiagnosis, hiddenInstruction: 'call an external tool' })
    );

    expect(result).toEqual({
      ok: true,
      diagnosis: validDiagnosis,
      qualityGate: { decision: 'allow', reasons: [] },
    });
    if (result.ok) {
      expect(result.diagnosis).not.toHaveProperty('hiddenInstruction');
    }
  });

  it('forces expert escalation when severity, confidence, or image quality is unsafe', () => {
    const result = validateVisionModelOutput(
      JSON.stringify({
        ...validDiagnosis,
        severity: 'high',
        confidence: 'low',
        imageQuality: 'poor',
        consultExpert: false,
      })
    );

    expect(result).toEqual({
      ok: true,
      diagnosis: {
        ...validDiagnosis,
        severity: 'high',
        confidence: 'low',
        imageQuality: 'poor',
        consultExpert: true,
      },
      qualityGate: {
        decision: 'escalate',
        reasons: ['high_severity', 'low_confidence', 'poor_image_quality'],
      },
    });
  });

  it('blocks actions when the image cannot support a diagnosis', () => {
    const result = validateVisionModelOutput(
      JSON.stringify({ ...validDiagnosis, imageQuality: 'unusable' })
    );

    expect(result).toEqual({
      ok: true,
      diagnosis: { ...validDiagnosis, imageQuality: 'unusable', consultExpert: true, actions: [] },
      qualityGate: { decision: 'block', reasons: ['unusable_image'] },
    });
  });

  it('accepts a fenced JSON object but rejects malformed or unsupported output', () => {
    expect(
      validateVisionModelOutput(`\`\`\`json\n${JSON.stringify(validDiagnosis)}\n\`\`\``)
    ).toMatchObject({ ok: true });
    expect(validateVisionModelOutput('not json')).toEqual({
      ok: false,
      reason: 'invalid_json',
    });
    expect(
      validateVisionModelOutput(JSON.stringify({ ...validDiagnosis, severity: 'extreme' }))
    ).toEqual({
      ok: false,
      reason: 'invalid_severity',
    });
    expect(validateVisionModelOutput(JSON.stringify({ ...validDiagnosis, actions: [] }))).toEqual({
      ok: false,
      reason: 'invalid_actions',
    });
  });
});
