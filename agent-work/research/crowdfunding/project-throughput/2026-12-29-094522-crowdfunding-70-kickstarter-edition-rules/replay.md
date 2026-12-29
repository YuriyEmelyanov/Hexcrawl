# Kickstarter. Точные выпуски и региональные процедуры

Срез продолжает закрытую партию Kickstarter с очередью из 304 нативных ID. Использованы ранее сохранённые публичные карточки с оригинальными наградами и новые точечные проверки издательских выпусков, в том числе LunaBear Games, Nord Games, 100% Soft и Goodman Games. Отдельно сохранена карточка готового островного гекскроула The Island Closest to Hell, для каталожной игры DND5.

Для повторения проверки распаковать Base64 и gzip из трёх файлов source-receipt-* в queue.ndjson, receipt-campaign-rewards.ndjson и receipt-publisher-originals.ndjson. Повторить adjudicate_exact.py с input-cursor.json и сохранённым batch70/webrobots.sqlite. Для проверки исторических кредитов выполнить verify_new_credit.py. Значения и хеши входов зафиксированы в launch-union-audit.json. Условные сигналы для v8 не используются до порога и повторной сверки общего набора свидетельств.
