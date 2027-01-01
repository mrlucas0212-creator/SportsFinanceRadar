import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";
import type { Section } from "./method-text.ts";

/** Ba trang thông tin tĩnh. Mỗi ngôn ngữ viết riêng, không dịch từng chữ. */
/** Trang có đang đếm lượt xem không (đã khai mã Cloudflare Web Analytics lúc dựng). Trang quyền riêng tư nói đúng theo trạng thái này. */
export const MEASURING = /^[0-9a-f]{32}$/.test(process.env.NEXT_PUBLIC_CF_BEACON_TOKEN ?? "");

export const INFO_PAGES = ["about", "privacy", "disclaimer"] as const;
export type InfoPage = (typeof INFO_PAGES)[number];

const PATHS: Record<InfoPage, Record<Locale, string>> = {
  about: { vi: "/vi/gioi-thieu", en: "/en/about" },
  privacy: { vi: "/vi/quyen-rieng-tu", en: "/en/privacy" },
  disclaimer: { vi: "/vi/mien-tru-trach-nhiem", en: "/en/disclaimer" },
};
export const infoPath = (page: InfoPage, locale: Locale) => PATHS[page][locale];
export const infoAlternates = (page: InfoPage, locale: Locale) => ({
  canonical: PATHS[page][locale],
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, PATHS[page][l]])), "x-default": PATHS[page][DEFAULT_LOCALE] },
});

/** Kho mã công khai: nơi báo lỗi và góp ý cho tới khi có kênh liên hệ riêng. */
export const FEEDBACK_URL = "https://github.com/mrlucas0212-creator/SportsFinanceRadar/issues";

export type InfoText = { title: string; link: string; description: string; lead: string; updated: string; sections: Section[]; feedback: string };

const TEXT: Record<InfoPage, Record<Locale, InfoText>> = {
  about: {
    vi: {
      title: "Giới thiệu",
      link: "Giới thiệu",
      description: "Sports Finance Radar là trang thể thao và tài chính bằng số liệu: xác suất có giải thích, dự đoán khoá trước giờ bóng lăn và tự chấm điểm công khai.",
      lead: "Sports Finance Radar gom số liệu thể thao và tài chính từ các nguồn công khai, tính ra xác suất, và nói rõ cách tính. Chúng tôi không nhận tiền cược và không khuyên ai đặt cược hay đầu tư.",
      updated: "Cập nhật ngày 22/12/2026",
      sections: [
        {
          id: "ba-lop",
          title: "Ba lớp, luôn tách riêng",
          body: ["Mỗi trang trận và trang cầu thủ có ba lớp, lớp nào cũng có nhãn để bạn biết mình đang đọc gì."],
          points: [
            "Số liệu: lịch, kết quả, bảng xếp hạng, lấy từ nguồn có ghi tên.",
            "Radar AI: xác suất do chúng tôi tính từ số liệu, kèm lý do.",
            "Huyền học: bài đọc theo ngày sinh và ngày thi đấu, để giải trí và suy ngẫm. Lớp này không dùng số liệu và không trộn vào Radar AI.",
          ],
        },
        {
          id: "khoa-va-cham",
          title: "Khoá trước, chấm sau",
          body: [
            "Dự đoán của Radar AI và bài đọc huyền học đều được khoá trước giờ bóng lăn. Sau khi khoá, cơ sở dữ liệu từ chối mọi lệnh sửa hay xoá.",
            "Mỗi dự đoán đã khoá được chép sang một sổ cái công khai trên GitHub, nơi lịch sử thay đổi do bên thứ ba lưu. Sau trận, chúng tôi chấm điểm từng nguồn và công bố cả khi kết quả không đẹp.",
          ],
        },
        {
          id: "nguon",
          title: "Nguồn dữ liệu",
          body: ["Chúng tôi chỉ dùng nguồn cho phép hiển thị, và ghi nguồn ngay trên trang dùng dữ liệu đó. Chúng tôi không cào dữ liệu từ trang khác."],
          points: [
            "Bóng đá: Football-Data.org.",
            "Tỉ giá: Ngân hàng Trung ương châu Âu (ECB).",
            "Lãi suất: Ngân hàng Dự trữ Liên bang New York.",
            "Lạm phát Mỹ: Cục Thống kê Lao động Mỹ (BLS).",
            "Ngày sinh vận động viên: Wikidata.",
          ],
        },
        {
          id: "gioi-han",
          title: "Điều chúng tôi chưa làm được",
          body: [
            "Radar AI chỉ biết kết quả các trận đã đá. Nó không biết chấn thương, đội hình hay thời tiết, và hiện kém mức dự báo của thị trường.",
            "Trang đang ở giai đoạn thử, mới có năm giải vô địch quốc gia lớn của châu Âu, Champions League và một số chỉ số tài chính. Các môn khác sẽ được bổ sung dần.",
          ],
        },
      ],
      feedback: "Báo lỗi hoặc góp ý",
    },
    en: {
      title: "About",
      link: "About",
      description: "Sports Finance Radar covers sport and finance with data: probabilities with reasons, forecasts locked before kick-off, and a public record of how they did.",
      lead: "Sports Finance Radar gathers sport and finance data from public sources, turns it into probabilities, and explains how. We take no bets and give no betting or investment advice.",
      updated: "Updated 22 December 2026",
      sections: [
        {
          id: "three-layers",
          title: "Three layers, always kept apart",
          body: ["Every match and player page has three layers. Each one is labelled so you know what you are reading."],
          points: [
            "Data: fixtures, results and tables from named sources.",
            "Radar AI: probabilities we calculate from that data, with reasons.",
            "Mystic: readings based on birth dates and match days, for entertainment and reflection. This layer uses no match data and is never mixed into Radar AI.",
          ],
        },
        {
          id: "lock-and-score",
          title: "Locked before, scored after",
          body: [
            "Radar AI forecasts and mystic readings are locked before kick-off. After that, the database rejects every edit or delete.",
            "Each locked forecast is copied to a public ledger on GitHub, where a third party keeps the change history. After the match we score every source and publish the result, good or bad.",
          ],
        },
        {
          id: "sources",
          title: "Data sources",
          body: ["We only use sources that allow display, and we credit each one on the pages that use it. We do not scrape other sites."],
          points: [
            "Football: Football-Data.org.",
            "Exchange rates: European Central Bank (ECB).",
            "Interest rates: Federal Reserve Bank of New York.",
            "US inflation: U.S. Bureau of Labor Statistics (BLS).",
            "Athlete birth dates: Wikidata.",
          ],
        },
        {
          id: "limits",
          title: "What we cannot do yet",
          body: [
            "Radar AI only knows past results. It knows nothing about injuries, line-ups or weather, and it is currently less accurate than market forecasts.",
            "The site is in a trial phase with the five big European leagues, the Champions League and a few finance indicators. Other sports will follow.",
          ],
        },
      ],
      feedback: "Report a problem or send feedback",
    },
  },
  privacy: {
    vi: {
      title: "Quyền riêng tư",
      link: "Quyền riêng tư",
      description: MEASURING ? "Sports Finance Radar không có tài khoản, không đặt cookie, chỉ đếm lượt xem ở dạng số gộp và không lưu ngày sinh bạn nhập vào Lá số fan." : "Sports Finance Radar không có tài khoản, không đặt cookie theo dõi và không lưu ngày sinh bạn nhập vào Lá số fan.",
      lead: MEASURING ? "Sports Finance Radar không yêu cầu đăng ký, không đặt cookie và không theo dõi bạn qua các trang khác. Trang chỉ đếm lượt xem ở dạng số gộp. Trang này nói rõ dữ liệu nào đi đâu." : "Hiện tại Sports Finance Radar không yêu cầu đăng ký, không đặt cookie và không gắn công cụ theo dõi nào. Trang này nói rõ dữ liệu nào đi đâu.",
      updated: "Cập nhật ngày 25/12/2026",
      sections: [
        {
          id: "khong-thu",
          title: "Những gì chúng tôi không thu",
          body: [],
          points: [
            "Không có tài khoản, nên không có tên, email hay mật khẩu của bạn.",
            MEASURING ? "Không cookie, không mã theo dõi của bên quảng cáo, không hồ sơ về từng người đọc." : "Không cookie, không mã theo dõi của bên quảng cáo hay bên phân tích.",
            "Ngày sinh bạn nhập ở Lá số fan được tính ngay trên máy của bạn. Nó không được gửi về máy chủ và mất khi bạn đóng trang.",
            "Thẻ ảnh Lá số fan được vẽ trên máy bạn. Nó chỉ rời máy khi chính bạn bấm chia sẻ hoặc tải về.",
          ],
        },
        {
          id: "tren-may-ban",
          title: "Những gì nằm trên máy của bạn",
          body: [
            "Khi bạn bấm \"Chọn làm đội của tôi\", trình duyệt ghi tên định danh của đội đó (ví dụ \"arsenal\") vào bộ nhớ của chính nó, để trang chủ hiện đội của bạn trước tiên.",
            "Khi bạn bấm chọn ở mục \"Bạn đoán\" trên trang trận, trình duyệt ghi lựa chọn đó (số của trận, bạn chọn gì, lúc nào, và sau trận là kết quả cùng lựa chọn của Radar AI) vào bộ nhớ của chính nó, tối đa 400 trận, để tính thành tích của bạn. Không có gì được gửi về máy chủ.",
            "Khi bạn bấm nút đổi giao diện sáng hoặc tối, trình duyệt lưu lựa chọn đó (\"light\" hoặc \"dark\") trong bộ nhớ riêng của nó, để lần sau trang mở đúng chế độ bạn chọn.",
            "Khi bạn bấm \"Ẩn tỉ số\" ở lịch trang chủ, trình duyệt ghi nhớ việc đó trong bộ nhớ của nó; bấm lần nữa là xoá.",
            "Ngoài bốn thứ trên, trang không lưu gì trên máy bạn. Riêng người của ban biên tập khi đăng nhập trang quản trị thì trình duyệt của họ giữ phiên đăng nhập; người đọc không có phần này.",
            "Huy hiệu các đội là ảnh nằm trên máy chủ của football-data.org. Khi trang hiện huy hiệu, trình duyệt của bạn tải ảnh trực tiếp từ đó, nên máy chủ ấy thấy địa chỉ IP của bạn như mọi trang web bạn ghé; trang không gửi kèm địa chỉ trang bạn đang xem.",
            "Lựa chọn này không được gửi về máy chủ và chúng tôi không biết bạn chọn đội nào. Bấm \"Bỏ chọn\" hoặc xoá dữ liệu trang trong trình duyệt là nó mất.",
          ],
        },
        ...(MEASURING ? [
        {
          id: "do-luot-xem",
          title: "Đo lượt xem",
          body: [
            "Trang dùng Cloudflare Web Analytics để biết trang nào được đọc và trang tải nhanh hay chậm. Công cụ này không đặt cookie, không lưu gì trên máy bạn và không theo bạn sang trang web khác.",
            "Mỗi lần bạn mở một trang, trình duyệt gửi cho Cloudflare: địa chỉ trang đang xem, trang đã dẫn bạn tới, loại trình duyệt và thiết bị, quốc gia suy ra từ địa chỉ IP, và thời gian tải trang. Cloudflare cho biết họ không lưu địa chỉ IP cho việc này và không dựng hồ sơ từng người.",
            "Chúng tôi chỉ thấy số gộp, ví dụ một trang có bao nhiêu lượt xem trong ngày. Chúng tôi không biết bạn là ai. Trình chặn quảng cáo hoặc chặn theo dõi thường chặn luôn công cụ này, và trang vẫn chạy bình thường.",
          ],
        },
        ] : []),
        {
          id: "nhat-ky",
          title: "Nhật ký máy chủ",
          body: [
            "Trang chạy trên hạ tầng của Cloudflare. Như mọi trang web, mỗi lượt truy cập để lại nhật ký kỹ thuật gồm địa chỉ IP, thời điểm, trang được mở và loại trình duyệt. Chúng tôi chỉ dùng nhật ký này để tìm lỗi và chống lạm dụng, không dùng để nhận diện bạn.",
          ],
        },
        {
          id: "nguoi-trong-trang",
          title: "Thông tin về vận động viên",
          body: [
            "Ngày sinh của vận động viên lấy từ nguồn công khai có ghi tên. Với cầu thủ dưới 18 tuổi, chúng tôi chỉ hiện tuổi, không hiện ngày sinh, và không có lớp huyền học.",
          ],
        },
        {
          id: "thay-doi",
          title: "Khi có thay đổi",
          body: [
            MEASURING ? "Nếu sau này trang có quảng cáo, tài khoản hay một công cụ đo khác, chúng tôi sẽ cập nhật trang này trước khi bật, và hỏi ý bạn ở những chỗ pháp luật yêu cầu." : "Nếu sau này trang có quảng cáo, tài khoản hay công cụ đo lượt xem, chúng tôi sẽ cập nhật trang này trước khi bật, và hỏi ý bạn ở những chỗ pháp luật yêu cầu.",
          ],
        },
      ],
      feedback: "Hỏi về dữ liệu của bạn",
    },
    en: {
      title: "Privacy",
      link: "Privacy",
      description: MEASURING ? "Sports Finance Radar has no accounts, sets no cookies, counts page views only in aggregate, and does not store the birth date you enter in the Fan chart." : "Sports Finance Radar has no accounts, sets no tracking cookies, and does not store the birth date you enter in the Fan chart.",
      lead: MEASURING ? "Sports Finance Radar needs no sign-up, sets no cookies and does not follow you across other sites. It only counts page views in aggregate. This page says which data goes where." : "Sports Finance Radar currently needs no sign-up, sets no cookies and runs no tracking tools. This page says which data goes where.",
      updated: "Updated 25 December 2026",
      sections: [
        {
          id: "not-collected",
          title: "What we do not collect",
          body: [],
          points: [
            "There are no accounts, so we hold no name, email or password of yours.",
            MEASURING ? "No cookies, no advertising trackers, and no profile of any individual reader." : "No cookies, and no advertising or analytics trackers.",
            "The birth date you enter in the Fan chart is processed on your own device. It is not sent to our servers and is gone when you close the page.",
            "The Fan chart card is drawn on your device. It only leaves it when you choose to share or download it.",
          ],
        },
        {
          id: "on-your-device",
          title: "What stays on your device",
          body: [
            "When you press \"Make this my team\", your browser saves that team's identifier (for example \"arsenal\") in its own storage, so the home page can show your team first.",
            "When you pick a result under \"Your call\" on a match page, your browser saves that pick (the match number, what you chose, when, and after the match the result and Radar AI's choice) in its own storage, for up to 400 matches, to work out your record. Nothing is sent to our servers.",
            "When you press the light or dark switch, your browser saves that choice (\"light\" or \"dark\") in its own storage, so the site opens in the mode you chose next time.",
            "When you press \"Hide scores\" on the home page fixture list, your browser remembers that in its own storage; press it again and it is removed.",
            "Apart from these four things, the site stores nothing on your device. Editorial staff who sign in to the admin page have their sign-in session kept by their own browser; readers are not affected.",
            "Team crests are images hosted by football-data.org. When a page shows a crest, your browser loads it straight from there, so that server sees your IP address as any website you visit does; the site does not pass along which page you are reading.",
            "The choice is never sent to our servers and we do not know which team you picked. Press \"Remove\", or clear the site's data in your browser, and it is gone.",
          ],
        },
        ...(MEASURING ? [
        {
          id: "page-views",
          title: "Counting page views",
          body: [
            "The site uses Cloudflare Web Analytics to learn which pages are read and how fast they load. It sets no cookies, stores nothing on your device and does not follow you to other websites.",
            "Each time you open a page, your browser sends Cloudflare: the address of the page, the page that led you here, your browser and device type, the country inferred from your IP address, and page load timings. Cloudflare states that it does not store IP addresses for this and builds no per-person profile.",
            "We only see totals, such as how many views a page had in a day. We do not know who you are. Ad blockers and tracking blockers usually block this tool too, and the site works the same without it.",
          ],
        },
        ] : []),
        {
          id: "logs",
          title: "Server logs",
          body: [
            "The site runs on Cloudflare's infrastructure. As with any website, each visit leaves a technical log with the IP address, time, page requested and browser type. We use these logs only to find faults and stop abuse, not to identify you.",
          ],
        },
        {
          id: "people-on-the-site",
          title: "Information about athletes",
          body: [
            "Athlete birth dates come from named public sources. For players under 18 we show age only, never the birth date, and there is no mystic layer.",
          ],
        },
        {
          id: "changes",
          title: "If this changes",
          body: [
            MEASURING ? "If the site later adds advertising, accounts or another measurement tool, we will update this page before switching it on, and ask for your consent where the law requires it." : "If the site later adds advertising, accounts or audience measurement, we will update this page before switching it on, and ask for your consent where the law requires it.",
          ],
        },
      ],
      feedback: "Ask about your data",
    },
  },
  disclaimer: {
    vi: {
      title: "Miễn trừ trách nhiệm",
      link: "Miễn trừ trách nhiệm",
      description: "Nội dung trên Sports Finance Radar để tham khảo và giải trí, không phải lời khuyên đặt cược, đầu tư hay quyết định cá nhân.",
      lead: "Mọi nội dung trên Sports Finance Radar là để hiểu thêm về thể thao và kinh tế. Không nội dung nào là lời khuyên đặt cược, đầu tư, hay cho các quyết định về sức khoẻ, tiền bạc và cuộc sống của bạn.",
      updated: "Cập nhật ngày 22/12/2026",
      sections: [
        {
          id: "xac-suat",
          title: "Xác suất không phải lời hứa",
          body: [
            "Xác suất là ước lượng từ số liệu quá khứ và có thể sai. Một đội được 70% vẫn thua ba trong mười lần. Chúng tôi công bố điểm chấm để bạn tự đánh giá mức tin cậy.",
            "Sports Finance Radar không nhận cược, không hiển thị tỉ lệ cược và không giới thiệu nhà cái.",
          ],
        },
        {
          id: "tai-chinh",
          title: "Số liệu tài chính",
          body: [
            "Tỉ giá, lãi suất và lạm phát trên trang là số tham chiếu do cơ quan công bố phát hành, có thể chậm hơn thị trường và có thể được chính cơ quan đó sửa lại. Đây không phải lời khuyên đầu tư. Các cơ quan này không bảo trợ và không chịu trách nhiệm về cách chúng tôi trình bày.",
          ],
        },
        {
          id: "huyen-hoc",
          title: "Huyền học",
          body: [
            "Lớp huyền học dựa trên truyền thống văn hoá, không có cơ sở khoa học, và chỉ để giải trí và suy ngẫm. Chúng tôi chấm điểm lớp này công khai như mọi nguồn khác.",
          ],
        },
        {
          id: "du-lieu",
          title: "Dữ liệu và thương hiệu",
          body: [
            "Số liệu lấy từ bên thứ ba có thể chậm hoặc sai. Khi thấy sai, hãy báo để chúng tôi sửa.",
            "Tên giải đấu và câu lạc bộ thuộc về chủ sở hữu của chúng. Sports Finance Radar không liên kết với giải đấu, câu lạc bộ hay cơ quan nào được nhắc tên.",
          ],
        },
      ],
      feedback: "Báo số liệu sai",
    },
    en: {
      title: "Disclaimer",
      link: "Disclaimer",
      description: "Content on Sports Finance Radar is for information and entertainment. It is not betting, investment or personal advice.",
      lead: "Everything on Sports Finance Radar is there to help you understand sport and the economy. None of it is advice on betting, investing, or decisions about your health, money or life.",
      updated: "Updated 22 December 2026",
      sections: [
        {
          id: "probabilities",
          title: "Probabilities are not promises",
          body: [
            "A probability is an estimate from past data and can be wrong. A team given 70% still loses three times in ten. We publish our scores so you can judge how far to trust them.",
            "Sports Finance Radar takes no bets, shows no betting odds and promotes no bookmakers.",
          ],
        },
        {
          id: "finance",
          title: "Finance figures",
          body: [
            "Exchange rates, interest rates and inflation shown here are reference figures from the publishing bodies. They can lag the market and may be revised by those bodies. They are not investment advice. Those bodies do not endorse and are not responsible for how we present their data.",
          ],
        },
        {
          id: "mystic",
          title: "The mystic layer",
          body: [
            "The mystic layer draws on cultural tradition, has no scientific basis, and is for entertainment and reflection only. We score it in public like every other source.",
          ],
        },
        {
          id: "data",
          title: "Data and names",
          body: [
            "Third-party data can be late or wrong. If you spot an error, tell us and we will fix it.",
            "Competition and club names belong to their owners. Sports Finance Radar is not affiliated with any competition, club or body named on the site.",
          ],
        },
      ],
      feedback: "Report wrong data",
    },
  },
};

export const infoText = (page: InfoPage, locale: Locale) => TEXT[page][locale];
