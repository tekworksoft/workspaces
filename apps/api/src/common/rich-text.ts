import { UnprocessableEntityException } from '@nestjs/common';
import {
  richTextToPlainText,
  RichTextTooLargeError,
  sanitizeRichText,
  type RichTextNode,
} from '@taskforge/shared';

export interface SanitizedRichText {
  doc: RichTextNode;
  text: string;
}

export function cleanRichText(input: unknown): SanitizedRichText {
  try {
    const doc = sanitizeRichText(input);
    return { doc, text: richTextToPlainText(doc) };
  } catch (err) {
    if (err instanceof RichTextTooLargeError)
      throw new UnprocessableEntityException({ code: 'CONTENT_TOO_LARGE' });
    throw err;
  }
}

export function cleanOptionalRichText(input: unknown): SanitizedRichText | null {
  return input === undefined || input === null ? null : cleanRichText(input);
}
