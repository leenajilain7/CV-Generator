import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
  type FileChild,
  type ParagraphChild
} from 'docx';
import type { CVData, CvCustomization } from '../../../types/cv';
import {
  buildDocumentData,
  type ExportLink,
  type ExportOptions,
  type NormalizedBullet,
  type NormalizedCvDocument
} from '../shared/documentData';
import { buildExportFilename } from '../shared/formatting';
import { resolveDocxStyles, type DocxResolvedStyles } from './docxStyles';

export type DocxExportResult = {
  bytes: Uint8Array;
  filename: string;
};

function cleanXml(value: string): string {
  if (!value) return '';
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
}

function buildHeaderParagraphs(
  docData: NormalizedCvDocument,
  styles: DocxResolvedStyles
): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  const alignment =
    styles.headerAlign === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT;

  const hasTitle = Boolean(docData.header.title);
  const hasContacts = docData.header.contacts.length > 0;

  // No header bottom divider — flows naturally into first section; Header identity uses Accent colour
  paragraphs.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment,
      spacing: {
        before: 0,
        after: hasTitle || hasContacts ? 40 : styles.headerAfterTwip
      },
      children: [
        new TextRun({
          text: cleanXml(docData.header.name),
          font: styles.fontFamily,
          size: styles.nameHalfPt,
          bold: true,
          color: styles.colors.accentHex
        })
      ]
    })
  );

  if (hasTitle) {
    paragraphs.push(
      new Paragraph({
        alignment,
        spacing: {
          before: 0,
          after: hasContacts ? styles.titleAfterTwip : styles.headerAfterTwip
        },
        children: [
          new TextRun({
            text: cleanXml(docData.header.title),
            font: styles.fontFamily,
            size: styles.titleHalfPt,
            bold: true,
            color: styles.colors.accentHex
          })
        ]
      })
    );
  }

  if (hasContacts) {
    const contactChildren: ParagraphChild[] = [];
    docData.header.contacts.forEach((contact, idx) => {
      const label = cleanXml(contact.label);
      if (!label) return;
      if (contactChildren.length > 0 && idx > 0) {
        contactChildren.push(
          new TextRun({
            text: ' | ',
            font: styles.fontFamily,
            size: styles.contactHalfPt,
            color: styles.colors.accentHex
          })
        );
      }
      if (contact.href) {
        contactChildren.push(
          new ExternalHyperlink({
            link: contact.href,
            children: [
              new TextRun({
                text: label,
                font: styles.fontFamily,
                size: styles.contactHalfPt,
                color: styles.colors.accentHex,
                underline: contact.href.startsWith('http')
                  ? { type: UnderlineType.SINGLE, color: styles.colors.accentHex }
                  : undefined
              })
            ]
          })
        );
      } else {
        contactChildren.push(
          new TextRun({
            text: label,
            font: styles.fontFamily,
            size: styles.contactHalfPt,
            color: styles.colors.accentHex
          })
        );
      }
    });

    paragraphs.push(
      new Paragraph({
        alignment,
        spacing: {
          before: 0,
          after: styles.headerAfterTwip,
          line: styles.lineRule240
        },
        children: contactChildren
      })
    );
  }

  return paragraphs;
}

function buildOneLineHeadingParagraph(
  headingText: string,
  link: ExportLink | undefined,
  keepNext: boolean,
  afterTwip: number,
  styles: DocxResolvedStyles
): Paragraph {
  const children: ParagraphChild[] = [];
  const safeHeading = cleanXml(headingText);
  if (safeHeading) {
    children.push(
      new TextRun({
        text: safeHeading,
        font: styles.fontFamily,
        size: styles.bodyHalfPt,
        bold: true,
        color: styles.colors.primaryHex
      })
    );
  }
  if (link) {
    if (children.length > 0) {
      children.push(
        new TextRun({
          text: ' | ',
          font: styles.fontFamily,
          size: styles.bodyHalfPt,
          bold: true,
          color: styles.colors.primaryHex
        })
      );
    }
    children.push(
      new ExternalHyperlink({
        link: link.href,
        children: [
          new TextRun({
            text: cleanXml(link.label),
            font: styles.fontFamily,
            size: styles.bodyHalfPt,
            bold: true,
            color: styles.colors.primaryHex,
            underline: { type: UnderlineType.SINGLE, color: styles.colors.accentHex }
          })
        ]
      })
    );
  }

  return new Paragraph({
    keepNext,
    keepLines: true,
    spacing: {
      before: 0,
      after: afterTwip,
      line: styles.lineRule240
    },
    children
  });
}

function buildLabeledLineParagraph(
  label: string,
  value: string,
  keepNext: boolean,
  afterTwip: number,
  styles: DocxResolvedStyles
): Paragraph {
  return new Paragraph({
    keepNext,
    keepLines: true,
    spacing: {
      before: 0,
      after: afterTwip,
      line: styles.lineRule240
    },
    children: [
      new TextRun({
        text: `${cleanXml(label)}: `,
        font: styles.fontFamily,
        size: styles.bodyHalfPt,
        bold: true,
        color: styles.colors.primaryHex
      }),
      new TextRun({
        text: cleanXml(value),
        font: styles.fontFamily,
        size: styles.bodyHalfPt,
        color: styles.colors.primaryHex
      })
    ]
  });
}

function buildNestedBulletParagraphs(
  bulletItems: NormalizedBullet[],
  entryEndAfter: number,
  styles: DocxResolvedStyles
): Paragraph[] {
  return bulletItems.map((bulletItem, idx) => {
    const isLast = idx === bulletItems.length - 1;
    return new Paragraph({
      bullet: { level: bulletItem.level },
      keepLines: true,
      spacing: {
        before: 0,
        after: isLast ? entryEndAfter : styles.bulletAfterTwip,
        line: styles.lineRule240
      },
      children: [
        new TextRun({
          text: cleanXml(bulletItem.text),
          font: styles.fontFamily,
          size: styles.bodyHalfPt,
          color: styles.colors.primaryHex
        })
      ]
    });
  });
}

function buildReferenceCellParagraphs(
  item:
    | {
        name: string;
        title: string;
        organization: string;
        email?: ExportLink;
        phone?: ExportLink;
      }
    | undefined,
  hasRowBelow: boolean,
  styles: DocxResolvedStyles
): Paragraph[] {
  if (!item) {
    return [new Paragraph({ children: [] })];
  }

  const out: Paragraph[] = [];
  const rowGap = hasRowBelow ? Math.max(40, styles.entryAfterTwip) : 0;
  const detailCount = [
    Boolean(item.title),
    Boolean(item.organization),
    Boolean(item.email),
    Boolean(item.phone)
  ].filter(Boolean).length;
  let remaining = detailCount;

  out.push(
    buildOneLineHeadingParagraph(
      item.name,
      undefined,
      remaining > 0,
      remaining > 0 ? 15 : rowGap,
      styles
    )
  );

  if (item.title) {
    remaining -= 1;
    out.push(
      new Paragraph({
        keepNext: remaining > 0,
        spacing: {
          before: 0,
          after: remaining > 0 ? 15 : rowGap,
          line: styles.lineRule240
        },
        children: [
          new TextRun({
            text: cleanXml(item.title),
            font: styles.fontFamily,
            size: styles.bodyHalfPt,
            color: styles.colors.primaryHex
          })
        ]
      })
    );
  }

  if (item.organization) {
    remaining -= 1;
    out.push(
      new Paragraph({
        keepNext: remaining > 0,
        spacing: {
          before: 0,
          after: remaining > 0 ? 15 : rowGap,
          line: styles.lineRule240
        },
        children: [
          new TextRun({
            text: cleanXml(item.organization),
            font: styles.fontFamily,
            size: styles.bodyHalfPt,
            color: styles.colors.primaryHex
          })
        ]
      })
    );
  }

  if (item.email) {
    remaining -= 1;
    out.push(
      new Paragraph({
        keepNext: remaining > 0,
        spacing: {
          before: 0,
          after: remaining > 0 ? 15 : rowGap,
          line: styles.lineRule240
        },
        children: [
          new TextRun({
            text: 'Email: ',
            font: styles.fontFamily,
            size: styles.bodyHalfPt,
            bold: true,
            color: styles.colors.primaryHex
          }),
          new ExternalHyperlink({
            link: item.email.href,
            children: [
              new TextRun({
                text: cleanXml(item.email.label),
                font: styles.fontFamily,
                size: styles.bodyHalfPt,
                color: styles.colors.primaryHex,
                underline: {
                  type: UnderlineType.SINGLE,
                  color: styles.colors.accentHex
                }
              })
            ]
          })
        ]
      })
    );
  }

  if (item.phone) {
    out.push(
      new Paragraph({
        spacing: {
          before: 0,
          after: rowGap,
          line: styles.lineRule240
        },
        children: [
          new TextRun({
            text: 'Phone: ',
            font: styles.fontFamily,
            size: styles.bodyHalfPt,
            bold: true,
            color: styles.colors.primaryHex
          }),
          new ExternalHyperlink({
            link: item.phone.href,
            children: [
              new TextRun({
                text: cleanXml(item.phone.label),
                font: styles.fontFamily,
                size: styles.bodyHalfPt,
                color: styles.colors.primaryHex
              })
            ]
          })
        ]
      })
    );
  }

  return out;
}

function buildSectionParagraphs(
  docData: NormalizedCvDocument,
  styles: DocxResolvedStyles
): FileChild[] {
  const paragraphs: FileChild[] = [];

  docData.sections.forEach((section, sectionIndex) => {
    paragraphs.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        keepLines: true,
        spacing: {
          before: sectionIndex === 0 ? 0 : styles.sectionBeforeTwip,
          after: styles.headingAfterTwip
        },
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: styles.sectionBorderSizeEighths,
            color: styles.colors.accentHex,
            space: 2
          }
        },
        children: [
          new TextRun({
            text: cleanXml(section.title.toUpperCase()),
            font: styles.fontFamily,
            size: styles.headingHalfPt,
            bold: true,
            color: styles.colors.accentHex
          })
        ]
      })
    );

    if (section.id === 'summary') {
      section.paragraphs.forEach((text, idx) => {
        const isLast = idx === section.paragraphs.length - 1;
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: {
              before: 0,
              after: isLast ? 0 : styles.entryAfterTwip,
              line: styles.lineRule240
            },
            children: [
              new TextRun({
                text: cleanXml(text),
                font: styles.fontFamily,
                size: styles.bodyHalfPt,
                color: styles.colors.primaryHex
              })
            ]
          })
        );
      });
    } else if (section.id === 'skills') {
      section.items.forEach((item, itemIdx) => {
        const isLast = itemIdx === section.items.length - 1;
        paragraphs.push(
          buildLabeledLineParagraph(
            item.category,
            item.skills,
            false,
            isLast ? 0 : 40,
            styles
          )
        );
      });
    } else if (section.id === 'education') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasMeta = Boolean(item.meta);
        const hasDesc = item.descriptionLines.length > 0;

        paragraphs.push(
          buildOneLineHeadingParagraph(
            item.heading,
            undefined,
            hasMeta || hasDesc,
            hasMeta || hasDesc ? 20 : entryEndAfter,
            styles
          )
        );

        if (hasMeta) {
          paragraphs.push(
            new Paragraph({
              keepNext: hasDesc,
              spacing: {
                before: 0,
                after: hasDesc ? 25 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(item.meta),
                  font: styles.fontFamily,
                  size: styles.metaHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        }

        item.descriptionLines.forEach((line, lineIdx) => {
          const isLastLine = lineIdx === item.descriptionLines.length - 1;
          paragraphs.push(
            new Paragraph({
              spacing: {
                before: 0,
                after: isLastLine ? entryEndAfter : 25,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(line),
                  font: styles.fontFamily,
                  size: styles.bodyHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        });
      });
    } else if (section.id === 'experience') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasMeta = Boolean(item.meta);
        const isParagraphMode = item.descriptionFormat === 'paragraph';
        const hasBody = isParagraphMode
          ? item.paragraphs.length > 0
          : item.bulletItems.length > 0;

        paragraphs.push(
          buildOneLineHeadingParagraph(
            item.heading,
            undefined,
            hasMeta || hasBody,
            hasMeta || hasBody ? 20 : entryEndAfter,
            styles
          )
        );

        if (hasMeta) {
          paragraphs.push(
            new Paragraph({
              keepNext: hasBody,
              spacing: {
                before: 0,
                after: hasBody ? 30 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(item.meta),
                  font: styles.fontFamily,
                  size: styles.metaHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        }

        if (isParagraphMode) {
          item.paragraphs.forEach((text, textIdx) => {
            const isLast = textIdx === item.paragraphs.length - 1;
            paragraphs.push(
              new Paragraph({
                keepLines: true,
                spacing: {
                  before: 0,
                  after: isLast ? entryEndAfter : styles.bulletAfterTwip,
                  line: styles.lineRule240
                },
                children: [
                  new TextRun({
                    text: cleanXml(text),
                    font: styles.fontFamily,
                    size: styles.bodyHalfPt,
                    color: styles.colors.primaryHex
                  })
                ]
              })
            );
          });
        } else {
          paragraphs.push(
            ...buildNestedBulletParagraphs(item.bulletItems, entryEndAfter, styles)
          );
        }
      });
    } else if (section.id === 'projects') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const isParagraphMode = item.descriptionFormat === 'paragraph';
        const hasBody = isParagraphMode
          ? item.paragraphs.length > 0
          : item.bulletItems.length > 0;
        const hasShort = item.shortDescriptionParagraphs.length > 0;
        const hasRole = Boolean(item.roleLine);
        const hasTech = Boolean(item.technologiesLine);
        const hasAfterHeading = hasShort || hasRole || hasTech || hasBody;

        paragraphs.push(
          buildOneLineHeadingParagraph(
            item.headingText,
            item.link,
            hasAfterHeading,
            hasAfterHeading ? 20 : entryEndAfter,
            styles
          )
        );

        item.shortDescriptionParagraphs.forEach((para, idx) => {
          const isLastShort = idx === item.shortDescriptionParagraphs.length - 1;
          const moreAfterShort = !isLastShort || hasRole || hasTech || hasBody;
          paragraphs.push(
            new Paragraph({
              keepNext: moreAfterShort,
              keepLines: true,
              spacing: {
                before: 0,
                after: moreAfterShort ? 20 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(para),
                  font: styles.fontFamily,
                  size: styles.bodyHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        });

        if (hasRole) {
          const moreAfterRole = hasTech || hasBody;
          paragraphs.push(
            buildLabeledLineParagraph(
              'Role',
              item.roleLine,
              moreAfterRole,
              moreAfterRole ? 20 : entryEndAfter,
              styles
            )
          );
        }

        if (hasTech) {
          paragraphs.push(
            buildLabeledLineParagraph(
              'Technologies',
              item.technologiesLine,
              hasBody,
              hasBody ? 30 : entryEndAfter,
              styles
            )
          );
        }

        if (isParagraphMode) {
          item.paragraphs.forEach((text, textIdx) => {
            const isLast = textIdx === item.paragraphs.length - 1;
            paragraphs.push(
              new Paragraph({
                keepLines: true,
                spacing: {
                  before: 0,
                  after: isLast ? entryEndAfter : styles.bulletAfterTwip,
                  line: styles.lineRule240
                },
                children: [
                  new TextRun({
                    text: cleanXml(text),
                    font: styles.fontFamily,
                    size: styles.bodyHalfPt,
                    color: styles.colors.primaryHex
                  })
                ]
              })
            );
          });
        } else {
          paragraphs.push(
            ...buildNestedBulletParagraphs(item.bulletItems, entryEndAfter, styles)
          );
        }
      });
    } else if (section.id === 'certifications') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        paragraphs.push(
          buildOneLineHeadingParagraph(
            item.headingText,
            item.link,
            false,
            isLastEntry ? 0 : 40,
            styles
          )
        );
      });
    } else if (section.id === 'leadership') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : 45;
        const hasMeta = Boolean(item.meta);
        const hasDesc = item.descriptionLines.length > 0;

        paragraphs.push(
          buildOneLineHeadingParagraph(
            item.headingText,
            undefined,
            hasMeta || hasDesc,
            hasMeta || hasDesc ? 15 : entryEndAfter,
            styles
          )
        );

        if (hasMeta) {
          paragraphs.push(
            new Paragraph({
              keepNext: hasDesc,
              spacing: {
                before: 0,
                after: hasDesc ? 15 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(item.meta),
                  font: styles.fontFamily,
                  size: styles.metaHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        }

        item.descriptionLines.forEach((line, lineIdx) => {
          const isLastLine = lineIdx === item.descriptionLines.length - 1;
          paragraphs.push(
            new Paragraph({
              spacing: {
                before: 0,
                after: isLastLine ? entryEndAfter : 20,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(line),
                  font: styles.fontFamily,
                  size: styles.bodyHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        });
      });
    } else if (section.id === 'publications') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasDesc = item.descriptionLines.length > 0;

        paragraphs.push(
          buildOneLineHeadingParagraph(
            item.headingText,
            item.link,
            hasDesc,
            hasDesc ? 20 : entryEndAfter,
            styles
          )
        );

        item.descriptionLines.forEach((line, lineIdx) => {
          const isLastLine = lineIdx === item.descriptionLines.length - 1;
          paragraphs.push(
            new Paragraph({
              spacing: {
                before: 0,
                after: isLastLine ? entryEndAfter : 25,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(line),
                  font: styles.fontFamily,
                  size: styles.bodyHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        });
      });
    } else if (section.id === 'references') {
      const noBorder = { style: BorderStyle.NONE, size: 0, color: 'auto' };
      const colWidthTwip = Math.floor(styles.contentWidthTwip / 2);
      const rows: TableRow[] = [];

      for (let i = 0; i < section.items.length; i += 2) {
        const hasRowBelow = i + 2 < section.items.length;
        const leftItem = section.items[i];
        const rightItem = section.items[i + 1];

        rows.push(
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: colWidthTwip, type: WidthType.DXA },
                borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
                margins: { top: 0, bottom: 0, left: 0, right: 180 },
                children: buildReferenceCellParagraphs(leftItem, hasRowBelow, styles)
              }),
              new TableCell({
                width: { size: colWidthTwip, type: WidthType.DXA },
                borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
                margins: { top: 0, bottom: 0, left: 180, right: 0 },
                children: buildReferenceCellParagraphs(rightItem, hasRowBelow, styles)
              })
            ]
          })
        );
      }

      paragraphs.push(
        new Table({
          layout: TableLayoutType.FIXED,
          width: { size: styles.contentWidthTwip, type: WidthType.DXA },
          columnWidths: [colWidthTwip, colWidthTwip],
          borders: {
            top: noBorder,
            bottom: noBorder,
            left: noBorder,
            right: noBorder,
            insideHorizontal: noBorder,
            insideVertical: noBorder
          },
          rows
        })
      );
    }
  });

  return paragraphs;
}

export async function generateCvDocx(
  cv: CVData,
  customization: CvCustomization,
  options?: ExportOptions
): Promise<DocxExportResult> {
  const docData = buildDocumentData(cv, customization, options);
  const styles = resolveDocxStyles(docData.customization);

  const children: FileChild[] = [
    ...buildHeaderParagraphs(docData, styles),
    ...buildSectionParagraphs(docData, styles)
  ];

  const footers = docData.options.includePageNumbers
    ? {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({
                  children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES],
                  font: styles.fontFamily,
                  size: styles.footerHalfPt,
                  color: styles.colors.primaryHex
                })
              ]
            })
          ]
        })
      }
    : undefined;

  const doc = new Document({
    title: `${cleanXml(docData.header.name)} — CV`,
    creator: 'ClearCV',
    description: `ATS-friendly CV (${styles.template}, ${styles.fontFamily})`,
    styles: {
      default: {
        document: {
          run: {
            font: styles.fontFamily,
            size: styles.bodyHalfPt,
            color: styles.colors.primaryHex
          },
          paragraph: {
            spacing: {
              line: styles.lineRule240
            }
          }
        },
        heading1: {
          run: {
            font: styles.fontFamily,
            size: styles.nameHalfPt,
            bold: true,
            color: styles.colors.accentHex
          }
        },
        heading2: {
          run: {
            font: styles.fontFamily,
            size: styles.headingHalfPt,
            bold: true,
            color: styles.colors.accentHex
          }
        },
        hyperlink: {
          run: {
            font: styles.fontFamily,
            color: styles.colors.accentHex,
            underline: {
              type: UnderlineType.SINGLE,
              color: styles.colors.accentHex
            }
          }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: styles.pageWidthTwip,
              height: styles.pageHeightTwip
            },
            margin: {
              top: styles.marginTwip,
              right: styles.marginTwip,
              bottom: styles.marginTwip,
              left: styles.marginTwip
            }
          }
        },
        footers,
        children
      }
    ]
  });

  const arrayBuffer = await Packer.toArrayBuffer(doc);
  return {
    bytes: new Uint8Array(arrayBuffer),
    filename: buildExportFilename(cv.personal.name, 'docx')
  };
}
