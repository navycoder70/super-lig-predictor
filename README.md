# Şampiyon AI · Süper Lig 2026–27

[Canlı demo](https://navycoder70.github.io/super-lig-predictor/) · [Portföy](https://navycoder70.github.io/tr/projeler/super-lig-predictor/)

Interactive Turkish football forecasts. Two LightGBM Poisson regressors, pre-match Elo, TreeSHAP and 100,000 Monte Carlo seasons run as a Python training pipeline and an Angular browser experience.

![Tahmin ekranı](preview.png)

## Dene

**Senaryo kur** ekranında bir derbi skoru seç, bir takımın kalan tüm maçlarını kazanmasını iste veya belirli haftalar için hücum katsayısını değiştir. Hesapla düğmesi temel tahmin ve yeni olasılık arasındaki yüzde puan farkını gösterir. Sabit skorlar hücum değişikliğinden önceliklidir. Skorlar tarayıcı belleğindedir.

## Veri ve değerlendirme

- [TFF](https://www.tff.org/?pageID=198) fikstürü ve 16. haftanın puanları season.json içinde. 21 Aralık 2026 kesitinde 144 maçın tamamı [Football-Data](https://www.football-data.co.uk/turkeym.php) sonuçlarıyla karşılaştırıldı. 17 sezon, 5.374 maç, 162 gelecek eşleşme. Eksik hükmen sonuçlar ve 2011–12 play-off aşaması arşivde yok. Puanlar oynanmış sonuçlardan hesaplanır.
- Eğitimde yalnızca maç öncesi özellikler kullanılır. İki gol dağılımı birbirinden bağımsız kabul edilir. Model gelecek maçlar arasında yeniden eğitilmez. Sezon sonunda eşit puanlı takımların kendi aralarındaki puan, averaj ve gol sayılarına, ardından genel averaja ve atılan gole bakılır. Kalan tam eşitlikler dönüşümlü çözülür. Resmî tescil kararı değildir.
- 2022–23 ile 2025–26 arasındaki dört sezonda genişleyen eğitim penceresiyle toplam 1.370 maç test edildi. Log kaybı her yıl geçmiş 1/X/2 sıklığı referansından düşük çıktı. Bu test maç sonuçlarını ölçer. Şampiyonluk ihtimallerinin kalibrasyonunu ölçmez.
- Sakatlık ve transfer akışı yok. Hücum katsayısı kullanıcının varsayımıdır. İlk dört ve son üç sıralamayı gösterir. Avrupa kupası haklarını modellemez.

## Geliştirme

Node 20+ ile `npm ci`, `npm run build`, `npm test`. Arayüz için `python -m http.server 8000 --directory docs --bind 127.0.0.1`. Test için `npm install --no-save --no-package-lock playwright-core@1.56.1` ve `node verify.cjs` kullan. Varsayılan Edge, Chrome için BROWSER=chrome.

Yerel API için Python 3.12 ile `pip install -r requirements.txt` ardından `uvicorn api:app`. [API şeması](http://127.0.0.1:8000/api/docs). PostgreSQL sürümü için POSTGRES_PASSWORD ortam değişkenini benzersiz, URL uyumlu bir değerle ayarla ve `docker compose up --build` çalıştır. Veritabanı veri tarihine göre sürümleri tutar. Pages sürümü statik dosyaları ve Web Worker kullanır.

## Veri yenileme

GitHub Actions içindeki **Refresh season** elle çalışır. Çıktıdaki iki JSON dosyasını inceleyip docs klasörüne al, testleri çalıştır ve yayımla. Otomatik canlı skor akışı yoktur. Yerelde raw dizinini oluştur, `pip install lightgbm numpy`, `python fetch.py` ve `python train.py` çalıştır. Gelecek maçlar için fikstür anahtarı ev sahibi ve deplasman takımıdır. Eski veriyle uyuşmayan skor veya takım adı eğitim sırasında inceleme gerektirir.
