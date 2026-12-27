// v7-personal-photos: Wired directly to the user's 3 uploaded hero photos (in media/)
// and all 17 photos in C:\Users\Pranay\birthday-scrapbook\birthday\ (via ../birthday/).
(function () {
  window.ScrapbookArt = {
    // Hero CD collage (3 unique uploaded photos)
    "cd-cover": 'url("media/hero-bench.jpg")',
    "cd-disc":  'url("media/hero-kiss.jpg")',
    "mini-1":   'url("media/hero-kiss.jpg")',
    "mini-2":   'url("media/hero-hug.jpg")',

    // Memories 5x3 grid (15 photos from ../birthday/)
    "grid-1":  'url("../birthday/IMG_20261014_152515.jpg")',
    "grid-2":  'url("../birthday/IMG_20261019_133637.jpg")',
    "grid-3":  'url("../birthday/IMG_20261019_153259.jpg")',
    "grid-4":  'url("../birthday/IMG_20261021_171541.jpg")',
    "grid-5":  'url("../birthday/IMG_20261030_122413.jpg")',
    "grid-6":  'url("../birthday/IMG_20261123_142121.jpg")',
    "grid-7":  'url("../birthday/IMG_20261123_142405.jpg")',
    "grid-8":  'url("../birthday/IMG_20261127_110847.jpg")',
    "grid-9":  'url("../birthday/IMG_20261128_150636.jpg")',
    "grid-10": 'url("../birthday/IMG_20261128_162325.jpg")',
    "grid-11": 'url("../birthday/IMG_20261208_102519.jpg")',
    "grid-12": 'url("../birthday/IMG_20261210_141741.jpg")',
    "grid-13": 'url("../birthday/IMG_20261211_144012.jpg")',
    "grid-14": 'url("../birthday/IMG_20261211_144031.jpg")',
    "grid-15": 'url("../birthday/IMG-20261212-WA0259.jpg")',

    // Final Polaroid (Forever) — remaining photo from ../birthday/
    // (Note: ../birthday/IMG-20261212-WA0276.jpg was previously used in the removed "Then" section.)
    "final":     'url("../birthday/IMG_20261213_115120.jpg")'
  };
})();
