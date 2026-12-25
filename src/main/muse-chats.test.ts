import { describe, expect, it } from 'vitest'
import {
  classifyMessage,
  countChat,
  isTodayMark,
  mergeChat,
  type MuseMessage,
  type MuseMessageKind,
} from './muse-chats'

describe('classifyMessage', () => {
  it.each([
    'tạo video 1 giây giáng sinh 🎄',
    'Làm video 2 giây về một con chó đang cười',
    'tạo 1 video con lợn cười 1 giây',
    'thêm 30s video chủ đề hoạt hình tom & jerry',
    'gửi anh video 1 giây chào',
    'Create a 5 second video of a cat',
    'please GENERATE\u202fa clip',
    'video mèo nhảy 3 giây',
  ])('a request: %s', (text) => expect(classifyMessage('user', text, 0)).toBe('ask'))

  it.each([
    'địa chỉ ip của anh',
    'Gà nhảy 1 giây',
    'video này hay quá nhỉ?',
    'làm sao để xem video',
    'làm thế nào tải video',
    'tạo ảnh con mèo',
    'the video looks good',
    `tạo ảnh ${'a '.repeat(60)} video`,
  ])('not a request by itself: %s', (text) => expect(classifyMessage('user', text, 0)).toBe('say'))

  it('a message with a video is a video, whatever it says', () => {
    expect(classifyMessage('muse', 'Không tạo được bản dài?', 1)).toBe('video')
    expect(classifyMessage('muse', '', 2)).toBe('video')
  })

  it.each([
    'Rất tiếc, tính năng tạo video hiện chưa khả dụng tại quốc gia/khu vực của bạn. Tôi tạo ảnh nhé?',
    'Mình chưa tạo được video con lợn cười 1 giây',
    "You've reached your weekly video generation limit. Upgrade now to create more videos.",
    'Sorry, I can’t make that video.',
    'Video generation is unavailable',
  ])('a refusal: %s', (text) => expect(classifyMessage('muse', text, 0)).toBe('refusal'))

  it.each([
    'Được, video 1 giây về cảnh gì, hoặc chữ gì hiện trên video? Gà nhảy 1 giây Lợn cười 1 giây',
    'Bạn muốn mình làm tiếp bản nào [[hatch_widget:widget-1]]',
  ])('asks back: %s', (text) => expect(classifyMessage('muse', text, 0)).toBe('question'))

  it.each(['Dạ, xong rồi anh.', 'Được, mình đang tạo video cho bạn.', ''])(
    'anything else: %s',
    (text) => expect(classifyMessage('muse', text, 0)).toBe('reply'),
  )

  it('looks for a refusal only at the start of a long message', () => {
    expect(classifyMessage('muse', `${'mẹo hay '.repeat(100)} bị chặn`, 0)).toBe('reply')
  })
})

/** Tin có video ở đây không ghi độ dài. */
const chat = (...kinds: (MuseMessageKind | number)[]): MuseMessage[] =>
  kinds.map((k, i) => ({
    id: String(i),
    kind: typeof k === 'number' ? 'video' : k,
    videos: typeof k === 'number' ? k : 0,
  }))

describe('countChat', () => {
  it.each<[string, (MuseMessageKind | number)[], [number, number, number]]>([
    ['nothing', [], [0, 0, 0]],
    ['a request with its video', ['ask', 'reply', 1], [1, 1, 1]],
    ['two videos for one request', ['ask', 1, 1], [2, 1, 1]],
    ['two videos in one message', ['ask', 2], [2, 1, 1]],
    ['Muse asks back', ['ask', 'question', 'say', 'reply', 1], [1, 1, 1]],
    ['Muse asks back, the answer says video again', ['ask', 'question', 'ask', 1], [1, 1, 1]],
    ['a refusal', ['ask', 'reply', 'refusal'], [0, 1, 0]],
    ['the same request again after a refusal', ['ask', 'refusal', 'ask', 'refusal'], [0, 2, 0]],
    ['the same request again without an answer', ['ask', 'ask', 1], [1, 2, 1]],
    ['an answer to a refusal that ends in a video', ['ask', 'refusal', 'say', 1], [1, 1, 1]],
    ['a video Muse sends by itself', ['reply', 1], [1, 0, 0]],
    ['a video by itself after a refusal', ['ask', 'refusal', 1], [1, 1, 0]],
    ['a video by itself after a finished request', ['ask', 1, 'question', 1], [2, 1, 1]],
    ['a request known only by its video', ['say', 'reply', 1], [1, 1, 1]],
    ['small talk', ['say', 'reply', 'say', 'reply'], [0, 0, 0]],
    ['a follow-up after a video', ['ask', 1, 'say', 1], [2, 2, 2]],
    ['still being made', ['ask', 'reply'], [0, 1, 0]],
    [
      'a question after a finished request does not hide the next one',
      ['ask', 1, 'question', 'ask', 1],
      [2, 2, 2],
    ],
  ])('%s', (_name, kinds, [videos, requests, withVideo]) =>
    expect(countChat(chat(...kinds))).toMatchObject({ videos, requests, withVideo }),
  )

  it('adds up the lengths, and counts the videos whose length is not known', () => {
    const video = (id: string, videos: number, seconds?: number): MuseMessage => ({
      id,
      kind: 'video',
      videos,
      ...(seconds === undefined ? {} : { seconds }),
    })
    const count = (...m: MuseMessage[]) => {
      const { videos, seconds, withoutLength } = countChat(m)
      return [videos, seconds, withoutLength]
    }
    expect(count()).toEqual([0, 0, 0])
    expect(count({ id: '0', kind: 'ask', videos: 0 }, video('1', 1, 3), video('2', 2, 62))).toEqual(
      [3, 65, 0],
    )
    expect(count(video('1', 1, 3), video('2', 2), video('3', 1, 0))).toEqual([4, 3, 2])
  })
})

describe('mergeChat', () => {
  const m = (id: string, kind: MuseMessageKind = 'reply'): MuseMessage => ({ id, kind, videos: 0 })
  it('keeps what was read earlier and takes the newest version of the rest', () => {
    expect(mergeChat([m('1'), m('2'), m('3')], [m('2', 'refusal'), m('3'), m('4')])).toEqual([
      m('1'),
      m('2', 'refusal'),
      m('3'),
      m('4'),
    ])
  })
  it('takes the new list when nothing overlaps, and keeps the old one when nothing was read', () => {
    expect(mergeChat([m('1')], [m('5')])).toEqual([m('5')])
    expect(mergeChat([m('1')], [])).toEqual([m('1')])
    expect(mergeChat([], [m('5')])).toEqual([m('5')])
  })
  it('never lists a message twice', () => {
    expect(mergeChat([], [m('5'), m('6'), m('5', 'say')])).toEqual([m('5', 'say'), m('6')])
  })
})

describe('isTodayMark', () => {
  it.each([
    '5:18 PM',
    '5:18\u202fPM',
    '17:18',
    ' 8:02 am ',
    'Today',
    'Today, 5:18 PM',
    'Today 5:18 PM',
  ])('today: %s', (text) => expect(isTodayMark(text)).toBe(true))
  it.each(['Dec 24, 8:12 PM', 'Yesterday, 8:12 PM', 'Monday 5:18 PM', '', 'Muse is typing'])(
    'not today: %s',
    (text) => expect(isTodayMark(text)).toBe(false),
  )
})
