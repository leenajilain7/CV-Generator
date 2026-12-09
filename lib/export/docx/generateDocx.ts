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
  TabStopType,
  TextRun,
  UnderlineType,
  type ParagraphChild
} from 'docx';
import type { CVData, CvCustomization } from '../../../types/cv';
import {
  buildDocumentData,
  type ExportOptions,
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

  const headerBottomBorder = {
    bottom: {
      style: BorderStyle.SINGLE,
      size: styles.headerBorderSizeEighths,
      color: styles.headerBorderColorHex,
      space: styles.headerPaddingBottomPt
    }
  };

  paragraphs.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment,
      spacing: {
        before: 0,
        after: hasTitle || hasContacts ? 40 : styles.headerAfterTwip
      },
      border: !hasTitle && !hasContacts ? headerBottomBorder : undefined,
      children: [
        new TextRun({
          text: cleanXml(docData.header.name),
          font: styles.fontFamily,
          size: styles.nameHalfPt,
          bold: true,
          color: styles.colors.primaryHex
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
        border: !hasContacts ? headerBottomBorder : undefined,
        children: [
          new TextRun({
            text: cleanXml(docData.header.title),
            font: styles.fontFamily,
            size: styles.titleHalfPt,
            bold: true,
            color: styles.colors.primaryHex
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
            text: ' · ',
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
                color: styles.colors.primaryHex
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
            color: styles.colors.primaryHex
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
        border: headerBottomBorder,
        children: contactChildren
      })
    );
  }

  return paragraphs;
}

function buildEntryHeaderParagraph(
  heading: string,
  dateText: string,
  keepNext: boolean,
  afterTwip: number,
  styles: DocxResolvedStyles
): Paragraph {
  const children: ParagraphChild[] = [];
  if (heading) {
    children.push(
      new TextRun({
        text: cleanXml(heading),
        font: styles.fontFamily,
        size: styles.bodyHalfPt,
        bold: true,
        color: styles.colors.primaryHex
      })
    );
  }
  if (dateText) {
    children.push(
      new TextRun({
        text: `${heading ? '\t' : ''}${cleanXml(dateText)}`,
        font: styles.fontFamily,
        size: styles.metaHalfPt,
        color: styles.colors.primaryHex
      })
    );
  }

  return new Paragraph({
    keepNext,
    keepLines: true,
    tabStops: [
      {
        type: TabStopType.RIGHT,
        position: styles.contentWidthTwip
      }
    ],
    spacing: {
      before: 0,
      after: afterTwip,
      line: styles.lineRule240
    },
    children
  });
}

function buildSectionParagraphs(
  docData: NormalizedCvDocument,
  styles: DocxResolvedStyles
): Paragraph[] {
  const paragraphs: Paragraph[] = [];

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
            color: styles.colors.primaryHex
          })
        ]
      })
    );

    if (section.id === 'summary') {
      section.paragraphs.forEach((text, idx) => {
        const isLast = idx === section.paragraphs.length - 1;
        paragraphs.push(
          new Paragraph({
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
    } else if (section.id === 'experience') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasMeta = Boolean(item.meta);
        const isParagraphMode = item.descriptionFormat === 'paragraph';
        const bodyItems = isParagraphMode ? item.paragraphs : item.bullets;
        const hasBody = bodyItems.length > 0;

        paragraphs.push(
          buildEntryHeaderParagraph(
            item.heading,
            item.dateRange,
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
                  italics: true,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        }

        bodyItems.forEach((text, textIdx) => {
          const isLastItem = textIdx === bodyItems.length - 1;
          paragraphs.push(
            new Paragraph({
              bullet: isParagraphMode ? undefined : { level: 0 },
              keepLines: true,
              spacing: {
                before: 0,
                after: isLastItem ? entryEndAfter : styles.bulletAfterTwip,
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
      });
    } else if (section.id === 'education') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasMeta = Boolean(item.meta);
        const hasDesc = item.descriptionLines.length > 0;

        paragraphs.push(
          buildEntryHeaderParagraph(
            item.heading,
            item.dateRange,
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
                after: hasDesc ? 30 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(item.meta),
                  font: styles.fontFamily,
                  size: styles.metaHalfPt,
                  italics: true,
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
                after: isLastLine ? entryEndAfter : 30,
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
    } else if (section.id === 'skills') {
      section.items.forEach((item, itemIdx) => {
        const isLast = itemIdx === section.items.length - 1;
        paragraphs.push(
          new Paragraph({
            spacing: {
              before: 0,
              after: isLast ? 0 : 40,
              line: styles.lineRule240
            },
            children: [
              new TextRun({
                text: `${cleanXml(item.category)}: `,
                font: styles.fontFamily,
                size: styles.bodyHalfPt,
                bold: true,
                color: styles.colors.primaryHex
              }),
              new TextRun({
                text: cleanXml(item.skills),
                font: styles.fontFamily,
                size: styles.bodyHalfPt,
                color: styles.colors.primaryHex
              })
            ]
          })
        );
      });
    } else if (section.id === 'projects') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasMeta = Boolean(item.meta);
        const hasLink = Boolean(item.link);
        const isParagraphMode = item.descriptionFormat === 'paragraph';
        const bodyItems = isParagraphMode ? item.paragraphs : item.bullets;
        const hasBody = bodyItems.length > 0;
        const hasTech = Boolean(item.technologies);
        const hasMoreAfterHeader = hasMeta || hasLink || hasBody || hasTech;

        paragraphs.push(
          buildEntryHeaderParagraph(
            item.heading,
            item.dateRange,
            hasMoreAfterHeader,
            hasMoreAfterHeader ? 20 : entryEndAfter,
            styles
          )
        );

        if (hasMeta) {
          const more = hasLink || hasBody || hasTech;
          paragraphs.push(
            new Paragraph({
              keepNext: more,
              spacing: {
                before: 0,
                after: more ? 25 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(item.meta),
                  font: styles.fontFamily,
                  size: styles.metaHalfPt,
                  italics: true,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        }

        if (item.link) {
          const more = hasBody || hasTech;
          paragraphs.push(
            new Paragraph({
              keepNext: more,
              spacing: {
                before: 0,
                after: more ? 30 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new ExternalHyperlink({
                  link: item.link.href,
                  children: [
                    new TextRun({
                      text: cleanXml(item.link.label),
                      font: styles.fontFamily,
                      size: styles.metaHalfPt,
                      color: styles.colors.primaryHex,
                      underline: { type: UnderlineType.SINGLE, color: styles.colors.accentHex }
                    })
                  ]
                })
              ]
            })
          );
        }

        bodyItems.forEach((text, textIdx) => {
          const isLastItem = textIdx === bodyItems.length - 1;
          const after = isLastItem
            ? hasTech
              ? 30
              : entryEndAfter
            : styles.bulletAfterTwip;
          paragraphs.push(
            new Paragraph({
              bullet: isParagraphMode ? undefined : { level: 0 },
              keepLines: true,
              spacing: {
                before: 0,
                after,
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

        if (hasTech) {
          paragraphs.push(
            new Paragraph({
              spacing: {
                before: 0,
                after: entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(item.technologies),
                  font: styles.fontFamily,
                  size: styles.metaHalfPt,
                  italics: true,
                  color: styles.colors.primaryHex
                })
              ]
            })
          );
        }
      });
    } else if (section.id === 'certifications') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasLink = Boolean(item.link);

        paragraphs.push(
          buildEntryHeaderParagraph(
            item.heading,
            item.date,
            hasLink,
            hasLink ? 20 : entryEndAfter,
            styles
          )
        );

        if (item.link) {
          paragraphs.push(
            new Paragraph({
              spacing: {
                before: 0,
                after: entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new ExternalHyperlink({
                  link: item.link.href,
                  children: [
                    new TextRun({
                      text: cleanXml(item.link.label),
                      font: styles.fontFamily,
                      size: styles.metaHalfPt,
                      color: styles.colors.primaryHex,
                      underline: { type: UnderlineType.SINGLE, color: styles.colors.accentHex }
                    })
                  ]
                })
              ]
            })
          );
        }
      });
    } else if (section.id === 'leadership') {
      section.items.forEach((item, itemIdx) => {
        const isLastEntry = itemIdx === section.items.length - 1;
        const entryEndAfter = isLastEntry ? 0 : styles.entryAfterTwip;
        const hasMeta = Boolean(item.meta);
        const hasDesc = item.descriptionLines.length > 0;

        paragraphs.push(
          buildEntryHeaderParagraph(
            item.heading,
            item.dateRange,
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
                after: hasDesc ? 30 : entryEndAfter,
                line: styles.lineRule240
              },
              children: [
                new TextRun({
                  text: cleanXml(item.meta),
                  font: styles.fontFamily,
                  size: styles.metaHalfPt,
                  italics: true,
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
                after: isLastLine ? entryEndAfter : 30,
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
    } else if (section.id === 'additional') {
      section.items.forEach((item, itemIdx) => {
        const isLast = itemIdx === section.items.length - 1;
        paragraphs.push(
          new Paragraph({
            spacing: {
              before: 0,
              after: isLast ? 0 : 40,
              line: styles.lineRule240
            },
            children: [
              new TextRun({
                text: `${cleanXml(item.label)}: `,
                font: styles.fontFamily,
                size: styles.bodyHalfPt,
                bold: true,
                color: styles.colors.primaryHex
              }),
              new TextRun({
                text: cleanXml(item.value),
                font: styles.fontFamily,
                size: styles.bodyHalfPt,
                color: styles.colors.primaryHex
              })
            ]
          })
        );
      });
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

  const children: Paragraph[] = [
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
            color: styles.colors.primaryHex
          }
        },
        heading2: {
          run: {
            font: styles.fontFamily,
            size: styles.headingHalfPt,
            bold: true,
            color: styles.colors.primaryHex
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
