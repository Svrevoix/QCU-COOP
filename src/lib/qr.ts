import QRCode from 'qrcode';

export async function generateQrDataUrl(value: string, width: number): Promise<string> {
	return QRCode.toDataURL(value, {
		errorCorrectionLevel: 'M',
		margin: 1,
		width,
		color: {
			dark: '#111827',
			light: '#ffffff'
		}
	});
}
