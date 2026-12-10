import { Button } from '@/components/ui/button'
import { Coins, CirclePlus, Gift, Package, Star } from 'lucide-react'
import React from 'react'

export default function page() {
  return (
    <div className='w-full min-h-[calc(100vh-3rem)] bg-background text-foreground px-4 sm:px-8 py-8 relative'>
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-end mb-4">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border bg-card text-sm font-medium">
            <span className="text-muted-foreground">Your Points:</span>
            <span className='font-semibold text-amber-600 dark:text-amber-400'>1362</span>
            <Coins className='w-4 h-4 text-amber-600 dark:text-amber-400' />
          </div>
        </div>

        <div className="w-full py-6 flex flex-col justify-center items-center text-center">
          <img src="/qode-logo.png" alt="Qode" className="w-20 h-20 object-contain mb-2" />
          <h1 className="text-3xl my-2 font-light"><span className='font-semibold'>Qode</span> Store</h1>
          <p className="my-2 text-sm sm:text-base text-muted-foreground">Shop in our store or redeem Qode rewards using Qode Coins.</p>
          <div className="flex flex-wrap justify-center items-center gap-3 mt-4">
            <Button variant="outline" className='rounded-full cursor-pointer text-sm sm:text-base px-5 h-10'><Gift className='w-4 h-4 mr-1.5' /> Redeem</Button>
            <Button variant="outline" className='rounded-full cursor-pointer text-sm sm:text-base px-5 h-10'><CirclePlus className='w-4 h-4 mr-1.5' /> Earn Coins</Button>
            <Button variant="outline" className='rounded-full cursor-pointer text-sm sm:text-base px-5 h-10'><Star className='w-4 h-4 mr-1.5' /> Premium</Button>
            <Button variant="outline" className='rounded-full cursor-pointer text-sm sm:text-base px-5 h-10'><Package className='w-4 h-4 mr-1.5' /> View Orders</Button>
          </div>
        </div>

        <div className="w-full mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-card border border-border rounded-xl p-3 flex flex-col gap-3 shadow-xs">
            <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-muted">
              <img src="/timeTravel.jpg" alt="Time Travel Ticket" className="w-full h-full object-cover" />
            </div>
            <div className="flex justify-between items-center gap-2">
              <div className="min-w-0">
                <h3 className="text-foreground font-semibold text-sm truncate">Time Travel Ticket</h3>
                <p className="text-muted-foreground text-xs truncate">For Daily Coding Challenge</p>
              </div>
              <Button size="sm" className='shrink-0 font-semibold'>70 <Coins className='w-4 h-4 ml-1' /></Button>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-3 flex flex-col gap-3 shadow-xs">
            <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-muted">
              <img src="/Premium.png" alt="30 Day Premium Subscription" className="w-full h-full object-cover" />
            </div>
            <div className="flex justify-between items-center gap-2">
              <div className="min-w-0">
                <h3 className="text-foreground font-semibold text-sm truncate">30 Day Premium Subscription</h3>
                <p className="text-muted-foreground text-xs truncate">Premium</p>
              </div>
              <Button size="sm" className='shrink-0 font-semibold'>6000 <Coins className='w-4 h-4 ml-1' /></Button>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-3 flex flex-col gap-3 shadow-xs">
            <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-muted">
              <img src="/tshirt.png" alt="Qode T-Shirt" className="w-full h-full object-cover" />
            </div>
            <div className="flex justify-between items-center gap-2">
              <div className="min-w-0">
                <h3 className="text-foreground font-semibold text-sm truncate">Qode T-Shirt</h3>
                <p className="text-muted-foreground text-xs truncate">Redeem Your High Quality T-Shirt</p>
              </div>
              <Button size="sm" className='shrink-0 font-semibold'>7200 <Coins className='w-4 h-4 ml-1' /></Button>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-3 flex flex-col gap-3 shadow-xs">
            <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-muted">
              <img src="/cap.png" alt="Qode Cap" className="w-full h-full object-cover" />
            </div>
            <div className="flex justify-between items-center gap-2">
              <div className="min-w-0">
                <h3 className="text-foreground font-semibold text-sm truncate">Qode Cap</h3>
                <p className="text-muted-foreground text-xs truncate">Comes in Black and White</p>
              </div>
              <Button size="sm" className='shrink-0 font-semibold'>6500 <Coins className='w-4 h-4 ml-1' /></Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
