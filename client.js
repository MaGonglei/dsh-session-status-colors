/**
 * Client half of the session-status-colors bundle.
 *
 * One slot registration in `sidebar.session.row.trailing` renders, for each
 * Session row, a scoped `<style>` rule that sets the row's text color, which
 * the Session title inherits (the time label, the leading state dot, and the
 * row actions all set their own color, so only the name changes). A second
 * registration adds a line naming the fault to the row's hover card.
 *
 * The category is derived from facts the Client already holds: the Session
 * status snapshot (pending interaction, running, completion unread), the
 * Session list row (format status, subagent catalog, main-view retention), and
 * the Host projection this bundle registers (`localSessionHealth`: how the
 * latest turn ended and whether a provider retry wait is in flight). No
 * Session is bound or activated to read any of it.
 */
window.__ModuleLoader__.load({
  id: '@magonglei/session-status-colors',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace owned by this bundle. */
    const NS = 'session-status-colors'

    const en = {
      'hover.error': 'The latest turn ended with an error',
      'hover.blocked': 'The latest turn was blocked',
      'hover.max-tokens': 'The latest turn hit the output limit',
      'hover.goal': 'The session goal is blocked',
      'hover.migration': 'This session needs a format migration before it can open',
    }

    const zh = {
      'hover.error': '最近一轮以错误结束',
      'hover.blocked': '最近一轮被拦截',
      'hover.max-tokens': '最近一轮达到输出上限',
      'hover.goal': '会话目标被阻塞',
      'hover.migration': '该会话需要先完成格式迁移才能打开',
    }

    /** Turn-end reasons reported as a fault; every other reason is not one. */
    const FAULT_OUTCOMES = new Set(['error', 'blocked', 'max-tokens'])

    /** One theme token per category, so light and dark both read correctly. */
    const COLORS = {
      waiting: 'var(--dsw-alias-state-warn-primary)',
      fault: 'var(--dsw-alias-state-error-primary)',
      // `--dsw-alias-brand-primary` is the brand's neutral ink (near-white in
      // dark, near-black in light), not an accent; the host uses the business
      // state token for its own active and focus accents.
      running: 'var(--dsw-alias-state-business-primary)',
      completed: 'var(--dsw-alias-state-success-primary)',
    }

    /** The trailing dot: a bare 6px disc filled with the category color. */
    const DOT_STYLE = {
      flex: 'none',
      display: 'inline-block',
      width: '6px',
      height: '6px',
      borderRadius: '50%',
      backgroundColor: 'currentColor',
    }

    /** The hover-card line, sized like the host's own status lines. */
    const HOVER_STYLE = {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      fontSize: '12px',
      lineHeight: '20px',
      color: 'var(--dsw-alias-hovercard-label-tertiary, var(--dsw-alias-label-secondary))',
    }

    /**
     * Build the scoped rule that colors one Session row.
     *
     * The host's row element carries `data-row-key="session:<id>"` and the
     * title inherits the row's color, so one rule on that attribute is enough
     * and no host class name is involved. The attribute is repeated to raise
     * specificity above the host's own single-class row color regardless of
     * stylesheet order.
     * @param {string} sessionId - the row's Session identity.
     * @param {string} color - a theme token reference.
     * @returns {string} the CSS rule.
     */
    function rowRule(sessionId, color) {
      const value = `session:${sessionId}`.replace(/["\\]/g, '\\$&').replace(/[\n\r\f]/g, ' ')
      return `[data-row-key="${value}"][data-row-key]{color:${color}}`
    }

    /**
     * Which fault, if any, the list row and its projection values report.
     * @param {Record<string, any> | undefined} row - the Session list row.
     * @param {Record<string, any> | undefined} values - its projection values.
     * @param {boolean} inMainView - whether the user is looking at this Session now.
     * @returns {string} a fault key, or an empty string for none.
     */
    function faultOf(row, values, inMainView) {
      const outcome = values?.localSessionHealth?.outcome
      // The log keeps a failed turn forever; the alarm ends when it is read.
      if (!inMainView && typeof outcome === 'string' && FAULT_OUTCOMES.has(outcome)) return outcome
      if (values?.goal?.goal?.phase === 'blocked') return 'goal'
      if (row?.formatStatus === 'migration-required') return 'migration'
      return ''
    }

    /**
     * Derive one row's category. A pending interaction outranks a fault, which
     * outranks running work, which outranks an unopened completion.
     *
     * A turn outcome is dropped once its Session is the main view: the durable
     * log keeps the failed turn, so without this the red title would outlive
     * the moment the user reads the failure. This mirrors how the host clears
     * its own unread-completion reminder.
     * @param {Record<string, any>} list - the Session list state.
     * @param {ReadonlyMap<string, any>} statuses - the Session status snapshot.
     * @param {string} sessionId - the row's Session identity.
     * @returns {{ category: string, fault: string }} the category and its fault key.
     */
    function derive(list, statuses, sessionId) {
      const status = statuses.get(sessionId)
      const row = list.byId[sessionId]
      const values = list.projectionsBySession[sessionId]?.values
      const pending = typeof status?.pendingInteraction?.kind === 'string'
        ? status.pendingInteraction.kind
        : ''
      const inMainView = (row?.retainedBy?.mainView ?? 0) > 0
      const fault = faultOf(row, values, inMainView)
      const catalog = values?.subagentCatalog
      const childRunning = Array.isArray(catalog) && catalog.some((child) => {
        const id = child?.id
        if (typeof id !== 'string') return false
        return (statuses.get(id)?.running ?? list.byId[id]?.running) === true
      })
      const running = (status?.running ?? row?.running) === true
        || childRunning
        || values?.localSessionHealth?.retrying === true
      let category = 'idle'
      if (pending !== '') category = 'waiting'
      else if (fault !== '') category = 'fault'
      else if (running) category = 'running'
      else if (status?.completionUnread === true) category = 'completed'
      return { category, fault }
    }

    /**
     * Read the facts one row needs. The list and status snapshots are read
     * whole and compared by identity, so a row re-renders only when one of
     * them is republished.
     */
    function useFacts(props) {
      const { sessionId, useSessionStatus, useSessions } = props
      const statuses = useSessionStatus(snapshot => snapshot)
      const list = useSessions(state => state)
      return React.useMemo(() => derive(list, statuses, sessionId), [list, statuses, sessionId])
    }

    /**
     * Trailing marker of one Session row: the scoped color rule, plus a red
     * dot when the Session has a fault.
     *
     * Only a fault gets a dot. The host already marks a pending decision, a
     * running Session, and an unopened completion in the row's leading cell
     * (an amber dot, a spinner, a green dot), so a second mark there would say
     * the same thing twice; a fault is the one state the host never marks.
     */
    function SessionStatusMarker(props) {
      const { sessionId, useWorkspaces } = props
      const facts = useFacts(props)
      const archived = useWorkspaces(snapshot => snapshot.archivedSessionIds.includes(sessionId))
      const color = COLORS[facts.category]
      if (archived || color === undefined) return null
      const rule = h('style', { dangerouslySetInnerHTML: { __html: rowRule(sessionId, color) } })
      if (facts.fault === '') return rule
      return h(React.Fragment, null,
        rule,
        h('span', {
          'data-session-status': 'fault',
          role: 'img',
          'aria-label': props.t(`hover.${facts.fault}`),
          style: { ...DOT_STYLE, color: COLORS.fault },
        }),
      )
    }

    /**
     * Hover-card line that names a fault. It renders whenever the Session has
     * one, including while a pending decision outranks it in the title color:
     * an amber row must never hide why it needs attention.
     */
    function SessionStatusHover(props) {
      const facts = useFacts(props)
      if (facts.fault === '') return null
      return h('div', { style: HOVER_STYLE, 'data-session-status': 'fault' },
        h('span', { style: { ...DOT_STYLE, color: COLORS.fault }, 'aria-hidden': 'true' }),
        h('span', null, props.t(`hover.${facts.fault}`)),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const disposeEn = ctx.locale.register(NS, 'en', en)
          const disposeZh = ctx.locale.register(NS, 'zh', zh)
          return () => { disposeEn(); disposeZh() }
        }, 'session-status-colors: dictionaries')
        ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
          name: 'sidebar.session.row.trailing', id: 'session-status-colors.marker', order: 5, locale: NS,
        }, SessionStatusMarker))
        ctx.slots.inject('sidebar.session.row.hover', () => ctx.slots.register({
          name: 'sidebar.session.row.hover', id: 'session-status-colors.fault', order: 5, locale: NS,
        }, SessionStatusHover))
      },
    }
  },
})
