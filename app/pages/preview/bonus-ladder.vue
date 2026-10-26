<script setup lang="ts">
import BonusLadderModal from '~/components/promotion/BonusLadderModal.vue'
import type { BonusLadderModal as Ladder } from '~/mock/promotion-modals'
import { REWARD_TYPE } from '~/constants/reward-types'
if (!import.meta.dev) throw createError({statusCode:404})
definePageMeta({layout:false})
const route=useRoute()
const previewFinalClaimable=route.query.final==='claimable'
const open=ref(false)
const modal=ref<Ladder>({kind:'bonus-ladder',endAt:0,startAt:0,remainingSeconds:0,periodId:'preview',nodes:Array.from({length:6},(_,i)=>({id:i+1,cost:[0,499,0,499,0,499][i]!,condition:0,paid:false,claimed:false,claimable:previewFinalClaimable?i===5:i===0,locked:previewFinalClaimable?i!==5:i>0,rewards:[{type:REWARD_TYPE.GC,num:3500},{type:REWARD_TYPE.SC,num:12}]}))})
function advance(node:{id:number}) { const current=modal.value.nodes.find(n=>n.id===node.id)!; current.claimed=true; const next=modal.value.nodes.find(n=>n.id===node.id+1); if(next){next.locked=false; next.claimable=next.cost===0} }
onMounted(()=>open.value=true)
</script>
<template><main style="min-height:100dvh;background:#09091d;color:white;padding:24px"><button @click="open=true">预览 Bonus Ladder（示例数据，不发起支付）</button><BonusLadderModal :open="open" :modal="modal" @close="open=false" @claim="advance" @buy="advance" /></main></template>
