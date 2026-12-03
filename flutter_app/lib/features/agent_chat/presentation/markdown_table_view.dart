import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/status_badge.dart';

sealed class _MdBlock {}

class _MdHeading extends _MdBlock {
  _MdHeading(this.text);
  final String text;
}

class _MdParagraph extends _MdBlock {
  _MdParagraph(this.text);
  final String text;
}

class _MdList extends _MdBlock {
  _MdList(this.items, {required this.ordered});
  final List<String> items;
  final bool ordered;
}

class _MdTable extends _MdBlock {
  _MdTable(this.headers, this.rows);
  final List<String> headers;
  final List<List<String>> rows;
}

class _MdCodeBlock extends _MdBlock {
  _MdCodeBlock(this.code);
  final String code;
}

/// Renders AI agent Markdown replies with horizontally scrollable ledger tables.
class MarkdownMessageView extends StatelessWidget {
  const MarkdownMessageView({
    super.key,
    required this.content,
    this.streaming = false,
  });

  final String content;
  final bool streaming;

  static const _statusTokens = {
    'pending',
    'approved',
    'rejected',
    'sent',
    'mock_sent',
    'mock sent',
    'failed',
    'overdue',
    'due_today',
    'due today',
    'upcoming',
    'paid',
  };

  static String _cleanSpaces(String s) =>
      s.replaceAll('\u00A0', ' ').replaceAll('\u202F', ' ');

  static List<String> _splitTableRow(String line) {
    final trimmed = _cleanSpaces(line).trim();
    final inner = trimmed
        .replaceFirst(RegExp(r'^\|'), '')
        .replaceFirst(RegExp(r'\|$'), '');
    return inner.split('|').map((c) => c.trim()).toList();
  }

  static bool _isSeparatorLine(String line) {
    final trimmed = _cleanSpaces(line).trim();
    if (!trimmed.contains('|') || !trimmed.contains('-')) return false;
    final cells = _splitTableRow(trimmed);
    return cells.length >= 2 &&
        cells.every((c) => RegExp(r'^:?-{2,}:?$').hasMatch(c));
  }

  static List<_MdBlock> _parse(String raw) {
    final lines = _cleanSpaces(raw).replaceAll('\r\n', '\n').split('\n');
    final blocks = <_MdBlock>[];
    var i = 0;

    while (i < lines.length) {
      final line = lines[i];
      final trimmed = line.trim();
      if (trimmed.isEmpty) {
        i += 1;
        continue;
      }

      if (trimmed.startsWith('```')) {
        final codeLines = <String>[];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.add(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;
        blocks.add(_MdCodeBlock(codeLines.join('\n')));
        continue;
      }

      if (trimmed.contains('|') &&
          i + 1 < lines.length &&
          _isSeparatorLine(lines[i + 1])) {
        final headers = _splitTableRow(trimmed);
        i += 2;
        final rows = <List<String>>[];
        while (i < lines.length) {
          final rTrim = lines[i].trim();
          if (rTrim.isEmpty || !rTrim.contains('|')) break;
          final cells = _splitTableRow(rTrim);
          while (cells.length < headers.length) {
            cells.add('-');
          }
          rows.add(cells.take(headers.length).toList(growable: false));
          i += 1;
        }
        blocks.add(_MdTable(headers, rows));
        continue;
      }

      final heading = RegExp(r'^#{1,4}\s+(.+)$').firstMatch(trimmed);
      if (heading != null) {
        blocks.add(_MdHeading(heading.group(1)!));
        i += 1;
        continue;
      }

      if (RegExp(r'^[-*•]\s+').hasMatch(trimmed)) {
        final items = <String>[];
        while (i < lines.length &&
            RegExp(r'^[-*•]\s+').hasMatch(lines[i].trim())) {
          items.add(lines[i].trim().replaceFirst(RegExp(r'^[-*•]\s+'), ''));
          i += 1;
        }
        blocks.add(_MdList(items, ordered: false));
        continue;
      }

      if (RegExp(r'^\d+\.\s+').hasMatch(trimmed)) {
        final items = <String>[];
        while (i < lines.length &&
            RegExp(r'^\d+\.\s+').hasMatch(lines[i].trim())) {
          items.add(lines[i].trim().replaceFirst(RegExp(r'^\d+\.\s+'), ''));
          i += 1;
        }
        blocks.add(_MdList(items, ordered: true));
        continue;
      }

      final paraLines = <String>[trimmed];
      i += 1;
      while (i < lines.length) {
        final next = lines[i].trim();
        if (next.isEmpty ||
            next.startsWith('```') ||
            next.startsWith('#') ||
            RegExp(r'^[-*•]\s+').hasMatch(next) ||
            RegExp(r'^\d+\.\s+').hasMatch(next) ||
            (next.contains('|') &&
                i + 1 < lines.length &&
                _isSeparatorLine(lines[i + 1]))) {
          break;
        }
        paraLines.add(next);
        i += 1;
      }
      blocks.add(_MdParagraph(paraLines.join('\n')));
    }
    return blocks;
  }

  TextSpan _inlineSpan(String text, TextStyle baseStyle) {
    final spans = <InlineSpan>[];
    final tokenPattern = RegExp(r'(\*\*[^*]+\*\*|`[^`]+`)');
    var start = 0;

    for (final match in tokenPattern.allMatches(text)) {
      if (match.start > start) {
        spans.add(TextSpan(text: text.substring(start, match.start)));
      }
      final token = match.group(0)!;
      if (token.startsWith('**') && token.endsWith('**')) {
        spans.add(
          TextSpan(
            text: token.substring(2, token.length - 2),
            style: baseStyle.copyWith(fontWeight: FontWeight.w700),
          ),
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        spans.add(
          TextSpan(
            text: token.substring(1, token.length - 1),
            style: AppTheme.monoStyle(
              fontSize: (baseStyle.fontSize ?? 13) - 1,
              color: AppTokens.primaryInk,
            ),
          ),
        );
      }
      start = match.end;
    }

    if (start < text.length) {
      spans.add(TextSpan(text: text.substring(start)));
    }
    return TextSpan(style: baseStyle, children: spans);
  }

  Widget _buildCellWidget(String raw, String header) {
    final clean = _cleanSpaces(raw).trim();
    final lower = clean.toLowerCase();
    if (_statusTokens.contains(lower)) {
      return StatusBadge(status: lower);
    }

    final isMonoCol = RegExp(
      r'(amount|pkr|total|id|invoice|phone|date)',
      caseSensitive: false,
    ).hasMatch(header);

    return SelectableText(
      clean,
      style: isMonoCol
          ? AppTheme.monoStyle(fontSize: 11, color: AppTokens.ink)
          : const TextStyle(fontSize: 12, color: AppTokens.ink),
    );
  }

  @override
  Widget build(BuildContext context) {
    final blocks = _parse(content);
    const bodyStyle = TextStyle(
      fontSize: 13,
      color: AppTokens.inkSecondary,
      height: 1.5,
    );

    if (blocks.isEmpty && streaming) {
      return const Text(
        'Thinking...',
        style: TextStyle(fontSize: 12, color: AppTokens.inkMuted),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: blocks.map((block) {
        switch (block) {
          case _MdHeading(:final text):
            return Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Text(
                text,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppTokens.ink,
                ),
              ),
            );
          case _MdParagraph(:final text):
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text.rich(_inlineSpan(text, bodyStyle)),
            );
          case _MdList(:final items, :final ordered):
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: List.generate(items.length, (idx) {
                  final prefix = ordered ? '${idx + 1}.' : '•';
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: 18,
                          child: Text(
                            prefix,
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppTokens.primaryInk,
                            ),
                          ),
                        ),
                        Expanded(
                          child: Text.rich(_inlineSpan(items[idx], bodyStyle)),
                        ),
                      ],
                    ),
                  );
                }),
              ),
            );
          case _MdCodeBlock(:final code):
            return Container(
              width: double.infinity,
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppTokens.surfaceSubtle,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppTokens.border),
              ),
              child: SelectableText(
                code,
                style: AppTheme.monoStyle(fontSize: 11),
              ),
            );
          case _MdTable(:final headers, :final rows):
            return Container(
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(
                color: AppTokens.surface,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppTokens.border),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: DataTable(
                    headingRowHeight: 36,
                    dataRowMinHeight: 38,
                    dataRowMaxHeight: 48,
                    horizontalMargin: 12,
                    columnSpacing: 18,
                    headingRowColor: WidgetStateProperty.all(
                      AppTokens.surfaceSubtle,
                    ),
                    columns: headers
                        .map(
                          (h) => DataColumn(
                            label: Text(
                              h,
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: AppTokens.inkSecondary,
                              ),
                            ),
                          ),
                        )
                        .toList(growable: false),
                    rows: rows
                        .map(
                          (row) => DataRow(
                            cells: List.generate(
                              headers.length,
                              (i) => DataCell(
                                _buildCellWidget(row[i], headers[i]),
                              ),
                            ),
                          ),
                        )
                        .toList(growable: false),
                  ),
                ),
              ),
            );
        }
      }).toList(growable: false),
    );
  }
}
