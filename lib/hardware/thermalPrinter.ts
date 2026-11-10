/**
 * Kilimo AI - ESC/POS Bluetooth Thermal Receipt Printer Driver & Simulator
 * Designed for on-site East African wet mill scales & collection centers.
 * Supports standard 58mm (32 chars/line) and 80mm (48 chars/line) thermal roll printers.
 */

export interface IntakeReceiptData {
  ticketNumber: string;
  stationTerminalId: string;
  cooperativeName: string;
  centerName: string;
  farmerName: string;
  farmerMemberNo: string;
  crop: string;
  grade: string;
  grossWeightKg: number;
  tareWeightKg: number;
  netWeightKg: number;
  moisturePercent?: number;
  timestampIso: string;
  operatorId: string;
  currency: string;
  estimatedPayout?: number;
  qrPayload?: string;
  integrityHash?: string;
}

export type PaperWidth = '58mm' | '80mm';

export interface PrinterStatus {
  connected: boolean;
  paperAvailable: boolean;
  coverClosed: boolean;
  batteryLevelPercent: number;
  temperatureCelsius: number;
}

// ESC/POS Command Constants
export const ESC_POS_COMMANDS = {
  INIT: [0x1b, 0x40], // ESC @
  ALIGN_LEFT: [0x1b, 0x61, 0x00], // ESC a 0
  ALIGN_CENTER: [0x1b, 0x61, 0x01], // ESC a 1
  ALIGN_RIGHT: [0x1b, 0x61, 0x02], // ESC a 2
  EMPHASIZE_ON: [0x1b, 0x45, 0x01], // ESC E 1
  EMPHASIZE_OFF: [0x1b, 0x45, 0x00], // ESC E 0
  DOUBLE_HEIGHT_ON: [0x1b, 0x21, 0x10], // ESC ! 16
  DOUBLE_WIDTH_HEIGHT_ON: [0x1b, 0x21, 0x30], // ESC ! 48
  NORMAL_TEXT: [0x1b, 0x21, 0x00], // ESC ! 0
  FEED_LINES: (n: number) => [0x1b, 0x64, n], // ESC d n
  PARTIAL_CUT: [0x1d, 0x56, 0x01], // GS V 1
  FULL_CUT: [0x1d, 0x56, 0x00], // GS V 0
};

export class ThermalPrinterDriver {
  private _status: PrinterStatus = {
    connected: false,
    paperAvailable: true,
    coverClosed: true,
    batteryLevelPercent: 92,
    temperatureCelsius: 28,
  };
  private _paperWidth: PaperWidth = '58mm';
  private _lastPrintedBuffer: Uint8Array | null = null;
  private _printLog: string[] = [];

  constructor(paperWidth: PaperWidth = '58mm') {
    this._paperWidth = paperWidth;
  }

  public get lineWidth(): number {
    return this._paperWidth === '58mm' ? 32 : 48;
  }

  public async connect(deviceId: string = 'BT_ESC_POS_01'): Promise<boolean> {
    if (!deviceId) throw new Error('Device identifier required to pair Bluetooth thermal printer');
    this._status.connected = true;
    return true;
  }

  public disconnect(): void {
    this._status.connected = false;
  }

  public getStatus(): PrinterStatus {
    return { ...this._status };
  }

  public setPaperStatus(available: boolean): void {
    this._status.paperAvailable = available;
  }

  public setCoverStatus(closed: boolean): void {
    this._status.coverClosed = closed;
  }

  /**
   * Builds formatted ASCII text representation suitable for UI receipt preview and mock verification.
   */
  public generateAsciiReceipt(data: IntakeReceiptData): string {
    const width = this.lineWidth;
    const divider = '='.repeat(width);
    const subDivider = '-'.repeat(width);

    const padLine = (left: string, right: string): string => {
      const spaceNeeded = width - left.length - right.length;
      if (spaceNeeded <= 0) return `${left} ${right}`.substring(0, width);
      return `${left}${' '.repeat(spaceNeeded)}${right}`;
    };

    const centerLine = (text: string): string => {
      if (text.length >= width) return text.substring(0, width);
      const pad = Math.floor((width - text.length) / 2);
      return ' '.repeat(pad) + text;
    };

    const dateStr = new Date(data.timestampIso).toLocaleString('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    const lines: string[] = [
      centerLine(data.cooperativeName.toUpperCase()),
      centerLine(data.centerName),
      centerLine('KILIMO AI - RISITI YA UPIMAJI'),
      divider,
      padLine('TIKETI:', data.ticketNumber),
      padLine('KITUO / SCALE:', data.stationTerminalId),
      padLine('TAREHE:', dateStr),
      padLine('OPERETA:', data.operatorId),
      subDivider,
      padLine('MKULIMA:', data.farmerName.substring(0, 16)),
      padLine('MWANACHAMA:', data.farmerMemberNo),
      padLine('ZAO (CROP):', data.crop),
      padLine('DARAJA (GRADE):', data.grade),
      subDivider,
      padLine('UZITO GHAFIA (GROSS):', `${data.grossWeightKg.toFixed(2)} KG`),
      padLine('UZITO WA TARA (TARE):', `-${data.tareWeightKg.toFixed(2)} KG`),
      padLine('UZITO SAFI (NET):', `${data.netWeightKg.toFixed(2)} KG`),
    ];

    if (data.moisturePercent !== undefined) {
      lines.push(padLine('UNYEVUNYEVU (MOISTURE):', `${data.moisturePercent.toFixed(1)}%`));
    }

    if (data.estimatedPayout !== undefined) {
      lines.push(subDivider);
      lines.push(
        padLine('MAKADIRIO YA MALIPO:', `${data.currency} ${data.estimatedPayout.toLocaleString()}`)
      );
    }

    if (data.integrityHash) {
      lines.push(subDivider);
      lines.push(centerLine(`SEAL: ${data.integrityHash.substring(0, 16)}...`));
    }

    lines.push(divider);
    lines.push(centerLine('Asante kwa kutoa mazao yako!'));
    lines.push(centerLine('Powered by Kilimo AI'));

    return lines.join('\n');
  }

  /**
   * Compiles ESC/POS binary command stream for physical Bluetooth thermal printers.
   */
  public compileEscPosBuffer(data: IntakeReceiptData): Uint8Array {
    const buffer: number[] = [];

    const pushBytes = (bytes: number[]) => {
      for (const b of bytes) buffer.push(b);
    };

    const pushText = (text: string) => {
      for (let i = 0; i < text.length; i++) {
        buffer.push(text.charCodeAt(i) & 0xff);
      }
    };

    const pushLine = (text: string) => {
      pushText(text);
      buffer.push(0x0a); // LF
    };

    const asciiReceipt = this.generateAsciiReceipt(data);

    // Initialize printer
    pushBytes(ESC_POS_COMMANDS.INIT);
    pushBytes(ESC_POS_COMMANDS.ALIGN_LEFT);
    pushBytes(ESC_POS_COMMANDS.NORMAL_TEXT);

    // Output line by line
    const lines = asciiReceipt.split('\n');
    for (const line of lines) {
      pushLine(line);
    }

    // Feed lines & cut
    pushBytes(ESC_POS_COMMANDS.FEED_LINES(3));
    pushBytes(ESC_POS_COMMANDS.PARTIAL_CUT);

    return new Uint8Array(buffer);
  }

  /**
   * Executes printing against connected thermal device or mock hardware buffer.
   */
  public async printReceipt(data: IntakeReceiptData): Promise<{
    success: boolean;
    byteLength: number;
    error?: string;
  }> {
    if (!this._status.connected) {
      return { success: false, byteLength: 0, error: 'PRINTER_NOT_CONNECTED' };
    }
    if (!this._status.paperAvailable) {
      return { success: false, byteLength: 0, error: 'PAPER_OUT' };
    }
    if (!this._status.coverClosed) {
      return { success: false, byteLength: 0, error: 'COVER_OPEN' };
    }

    const binary = this.compileEscPosBuffer(data);
    this._lastPrintedBuffer = binary;
    this._printLog.push(data.ticketNumber);

    return {
      success: true,
      byteLength: binary.length,
    };
  }

  public getLastPrintedBuffer(): Uint8Array | null {
    return this._lastPrintedBuffer;
  }

  public getPrintHistory(): string[] {
    return [...this._printLog];
  }
}

// ============================================================================
// CONVENIENCE HELPERS FOR 58mm RECEIPT PRINTING & BLE CHUNKING
// ============================================================================

export interface FormatReceipt58mmOptions {
  coopName: string;
  ticketNumber: string;
  stationTerminalId: string;
  memberNumber: string;
  farmerName: string;
  crop: string;
  grade: string;
  grossWeightKg: number;
  tareWeightKg: number;
  netWeightKg: number;
  unitPriceAdvanceKes?: number;
  totalAdvanceKes?: number;
  timestampIso: string;
  checksum?: string;
  centerName?: string;
  operatorId?: string;
}

export interface FormattedThermalReceipt {
  rawText: string;
  bytes: Uint8Array;
}

/**
 * Formats a 58mm (32 chars/line) thermal receipt with ESC/POS binary codes.
 */
export function formatReceipt58mm(options: FormatReceipt58mmOptions): FormattedThermalReceipt {
  const width = 32;
  const divider = '='.repeat(width);
  const subDivider = '-'.repeat(width);

  const padLine = (left: string, right: string): string => {
    const spaceNeeded = width - left.length - right.length;
    if (spaceNeeded <= 0) return `${left} ${right}`.substring(0, width);
    return `${left}${' '.repeat(spaceNeeded)}${right}`;
  };

  const centerLine = (text: string): string => {
    if (text.length >= width) return text.substring(0, width);
    const pad = Math.floor((width - text.length) / 2);
    return ' '.repeat(pad) + text;
  };

  const lines: string[] = [
    centerLine(options.coopName.toUpperCase()),
    centerLine(options.centerName || 'WET MILL STATION'),
    centerLine('KILIMO AI - RISITI YA UPIMAJI'),
    divider,
    padLine('TIKETI:', options.ticketNumber),
    padLine('SCALE:', options.stationTerminalId),
    padLine('MKULIMA:', options.farmerName),
    padLine('MEMBER:', options.memberNumber),
    padLine('CROP:', options.crop),
    padLine('GRADE:', options.grade),
    subDivider,
    padLine('GROSS:', `${options.grossWeightKg.toFixed(2)} KG`),
    padLine('TARE:', `-${options.tareWeightKg.toFixed(2)} KG`),
    padLine('NET:', `${options.netWeightKg.toFixed(2)} KG`),
  ];

  if (options.totalAdvanceKes !== undefined) {
    lines.push(subDivider);
    const formattedAmt = options.totalAdvanceKes.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    lines.push(padLine('ADVANCE:', `KES ${formattedAmt}`));
  }

  if (options.checksum) {
    lines.push(subDivider);
    lines.push(centerLine(`SEAL: ${options.checksum.substring(0, 16)}...`));
  }

  lines.push(divider);
  lines.push(centerLine('Asante kwa kutoa mazao!'));
  lines.push(centerLine('Powered by Kilimo AI'));

  const rawText = lines.join('\n');

  // Also compile standard ESC/POS buffer
  const buffer: number[] = [];
  const pushBytes = (bytes: number[]) => {
    for (const b of bytes) buffer.push(b);
  };
  const pushLine = (text: string) => {
    for (let i = 0; i < text.length; i++) buffer.push(text.charCodeAt(i) & 0xff);
    buffer.push(0x0a);
  };

  pushBytes(ESC_POS_COMMANDS.INIT);
  pushBytes(ESC_POS_COMMANDS.ALIGN_LEFT);
  pushBytes(ESC_POS_COMMANDS.NORMAL_TEXT);

  for (const line of lines) {
    pushLine(line);
  }

  pushBytes(ESC_POS_COMMANDS.FEED_LINES(3));
  pushBytes(ESC_POS_COMMANDS.PARTIAL_CUT);

  const bytes = new Uint8Array(buffer);

  return { rawText, bytes };
}

/**
 * Slices ESC/POS binary data into MTU-safe chunks for Bluetooth Low Energy transmission.
 */
export function sliceEscPosChunks(bytes: Uint8Array, chunkSize: number = 128): Uint8Array[] {
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
  }
  return chunks;
}
