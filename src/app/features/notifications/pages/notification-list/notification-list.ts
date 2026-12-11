import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { TagModule } from 'primeng/tag';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  NOTIFICATION_CATEGORIES,
  NotificationCategory,
  NotificationItem,
  NotificationService
} from '../../services/notification.service';

@Component({
  selector: 'app-notification-list',
  imports: [CommonModule, ButtonModule, TagModule, PaginatorModule],
  templateUrl: './notification-list.html',
  styleUrl: './notification-list.scss'
})
export class NotificationList implements OnInit {
  readonly categories = NOTIFICATION_CATEGORIES;
  selectedCategory: NotificationCategory | null = null;
  unreadOnly = false;
  loading = false;
  items: NotificationItem[] = [];
  totalElements = 0;
  unreadCount = 0;
  page = 0;
  size = 20;

  constructor(
    public readonly notificationService: NotificationService,
    public readonly authService: AuthService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.load();
  }

  selectCategory(category: NotificationCategory | null): void {
    if (this.selectedCategory === category) {
      return;
    }
    this.selectedCategory = category;
    this.page = 0;
    this.load();
  }

  setUnreadOnly(unreadOnly: boolean): void {
    if (this.unreadOnly === unreadOnly) {
      return;
    }
    this.unreadOnly = unreadOnly;
    this.page = 0;
    this.load();
  }

  onPageChange(event: PaginatorState): void {
    this.page = event.page ?? 0;
    this.size = event.rows ?? this.size;
    this.load();
  }

  canNavigate(item: NotificationItem): boolean {
    if (!item.actionRoute) {
      return false;
    }
    return !item.adminOnlyAction || this.authService.isAdmin();
  }

  openItem(item: NotificationItem): void {
    const navigate = () => {
      if (this.canNavigate(item) && item.actionRoute) {
        this.router.navigateByUrl(item.actionRoute);
      }
    };

    if (!item.read) {
      this.notificationService.markRead(item.id).subscribe({
        next: res => {
          item.read = res.read;
          item.readAt = res.readAt;
          this.unreadCount = res.unreadCount;
          navigate();
        },
        error: () => navigate()
      });
    } else {
      navigate();
    }
  }

  toggleRead(item: NotificationItem, event: Event): void {
    event.stopPropagation();
    const request$ = item.read
      ? this.notificationService.markUnread(item.id)
      : this.notificationService.markRead(item.id);
    request$.subscribe({
      next: res => {
        item.read = res.read;
        item.readAt = res.readAt;
        this.unreadCount = res.unreadCount;
        if (this.unreadOnly && item.read) {
          this.load();
        }
      }
    });
  }

  markAllRead(): void {
    this.notificationService.markAllRead(this.selectedCategory).subscribe({
      next: res => {
        this.unreadCount = res.unreadCount;
        this.load();
      }
    });
  }

  load(): void {
    this.loading = true;
    this.notificationService.list({
      category: this.selectedCategory,
      unreadOnly: this.unreadOnly,
      page: this.page,
      size: this.size
    }).subscribe({
      next: response => {
        this.items = response.items;
        this.totalElements = response.totalElements;
        this.unreadCount = response.unreadCount;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }
}
